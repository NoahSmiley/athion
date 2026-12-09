import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { memberEvents } from "@/lib/db/schema";
import { changePassword, checkAuthKey, findAccountById, readCredentials, upgradeLegacy } from "@/lib/auth/accounts";
import { isAuthKey, isDmVault } from "@/lib/auth/kdf";
import { getCurrentUser } from "@/lib/auth/roles";
import { fromThisSite } from "@/lib/ide-auth";
import { checkPasswordAttempt, retryAfter } from "@/lib/rate-limit";

/**
 * POST { oldAuthKey, salt, kdf, authKey, dmVault }: the signed-in member changes their password.
 * The page derived oldAuthKey from the current password (with the salt POST /api/auth/prelogin
 * gives), checked the new one against the password rules and derived its authKey with a fresh
 * salt. If the account has a Flux DM vault (GET /api/me/vault), the page opened it with the old
 * password's unlockKey and sends it sealed with the new one's as `dmVault`: required then, refused
 * when there is none. Athion never receives either password, with one exception: an account not
 * yet moved to the new sign-in answers 409 `{ upgrade: true }`, and the page sends the current
 * password once (`password`), as signing in does.
 *
 * 200 `{ ok }`; 401 `{ reason: "invalid" }` when oldAuthKey isn't the current password's; 400 for
 * a malformed body, `reason: "vault_required"` or `"no_vault"`; 409 `{ reason: "changed" }` if the
 * password or vault changed while this was checked; 429 past the sign-in limits, which this shares.
 */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const me = await getCurrentUser();
  const found = me ? await findAccountById(me.id) : null;
  if (!found) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  let account = found;

  const body = await request.json().catch(() => null);
  const creds = readCredentials(body);
  const oldAuthKey: unknown = body?.oldAuthKey;
  const sentVault: unknown = body?.dmVault ?? null;
  const dmVault = isDmVault(sentVault) ? sentVault : null;
  if (!creds.ok || !isAuthKey(oldAuthKey) || (sentVault !== null && !dmVault)) {
    return NextResponse.json({ error: "Reload the page and try again.", reason: "bad_request" }, { status: 400 });
  }

  const limit = checkPasswordAttempt(request, account.email);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many tries. Wait a few minutes and try again.", reason: "busy" }, { status: 429, headers: retryAfter(limit.retryAfterMs) });
  }

  const wrong = () => NextResponse.json({ error: "That isn't your current password.", reason: "invalid" }, { status: 401 });
  const checked = await checkAuthKey(account, oldAuthKey);
  if (!checked.ok && checked.reason === "upgrade") {
    const password: unknown = body?.password;
    if (typeof password !== "string" || !password) {
      return NextResponse.json({ error: "Athion is moving your account to its new sign-in.", upgrade: true }, { status: 409 });
    }
    const upgraded = await upgradeLegacy(account, oldAuthKey, password);
    if (!upgraded.ok) {
      return upgraded.reason === "mismatch"
        ? NextResponse.json({ error: "Your browser couldn't prepare the change. Reload the page and try again.", reason: "bad_request" }, { status: 400 })
        : wrong();
    }
    account = upgraded.account;
  } else if (!checked.ok) {
    return wrong();
  }

  const changed = await changePassword(account, creds.credentials, dmVault);
  if (!changed.ok) return NextResponse.json({ error: changed.error, reason: changed.reason }, { status: changed.status });
  await db.insert(memberEvents).values({ userId: account.id, actorId: account.id, kind: "password", detail: "web" });
  return NextResponse.json({ ok: true });
}
