import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { memberEvents } from "@/lib/db/schema";
import { changePassword, checkKey, findAccountById, needsWebKey, readCredentials, stateOf, upgradeLegacy } from "@/lib/auth/accounts";
import { isAuthKey } from "@/lib/auth/kdf";
import { getCurrentUser } from "@/lib/auth/roles";
import { startSession } from "@/lib/auth/session";
import { fromThisSite } from "@/lib/ide-auth";
import { checkPasswordAttempt, recordPasswordFailure, retryAfter } from "@/lib/rate-limit";

/**
 * POST { oldAuthKey, salt, kdf, authKey, fluxKeyHash }: the signed-in member changes their
 * password. The page derived oldAuthKey (the current password's webKey, with the salt POST
 * /api/auth/prelogin gives), checked the new password against the rules, and derived from it, with
 * a fresh salt, its webKey (`authKey`) and the SHA-256 of its fluxKey. Both verifiers are set from
 * the new keys; the Flux DM vault is DROPPED and its epoch goes up by one, as on every password
 * change (every Flux computer then moves its keys under the new password).
 *
 * An account from before (a bcrypt hash) answers 409 `{ upgrade: true }`; the page sends the
 * current password itself once (`password`, in place of oldAuthKey), which is the one-time upgrade
 * (lib/auth/accounts.ts, upgradeLegacy).
 *
 * 200 `{ ok, epoch }`; 401 `{ reason: "invalid" }` when the current password is wrong; 400
 * `{ reason: "bad_request" }`; 409 `{ upgrade: true }`; 409 `{ reason: "changed" }` if the password
 * changed while this was checked; 429 past the sign-in limits, which this shares.
 */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const me = await getCurrentUser();
  const account = me ? await findAccountById(me.id) : null;
  if (!account) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (needsWebKey(account)) {
    // A password last set through Flux has no athion.me key yet: signing in again here finishes it.
    return NextResponse.json(
      { error: "You changed your password in Flux. Sign out and sign in again here to finish, then change it.", reason: "finish_sign_in" },
      { status: 409 },
    );
  }

  const body = await request.json().catch(() => null);
  const creds = readCredentials(body, "web");
  const oldAuthKey: unknown = body?.oldAuthKey;
  const password: unknown = body?.password;
  const legacy = stateOf(account) === "legacy";
  if (!creds.ok || (!legacy && !isAuthKey(oldAuthKey))) {
    return NextResponse.json({ error: "Reload the page and try again.", reason: "bad_request" }, { status: 400 });
  }

  const limit = checkPasswordAttempt(request, account.email);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many tries. Wait a few minutes and try again.", reason: "busy" }, { status: 429, headers: retryAfter(limit.retryAfterMs) });
  }
  const wrong = () => {
    recordPasswordFailure(account.email);
    return NextResponse.json({ error: "That isn't your current password.", reason: "invalid" }, { status: 401 });
  };

  let epoch: number;
  if (legacy) {
    if (typeof password !== "string" || !password) {
      return NextResponse.json({ error: "Athion is moving your account to its new sign-in.", upgrade: true }, { status: 409 });
    }
    const upgraded = await upgradeLegacy(account, password, creds.credentials);
    if (!upgraded.ok) return wrong();
    epoch = upgraded.account.dmVaultEpoch;
  } else {
    const checked = await checkKey(account, oldAuthKey as string, "web");
    if (!checked.ok) return wrong();
    const changed = await changePassword(checked.account, creds.credentials, "web");
    if (!changed.ok) return NextResponse.json({ error: changed.error, reason: changed.reason }, { status: changed.status });
    epoch = changed.epoch;
  }
  await db.insert(memberEvents).values({ userId: account.id, actorId: account.id, kind: "password", detail: "web" });
  // Every other athion.me session of the account ended with the change; this browser gets a new one.
  await startSession(account.id);
  return NextResponse.json({ ok: true, epoch });
}
