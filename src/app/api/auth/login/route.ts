import { NextResponse } from "next/server";
import { checkAuthKey, findAccount, readLogin, upgradeLegacy } from "@/lib/auth/accounts";
import { isAuthKey } from "@/lib/auth/kdf";
import { signToken } from "@/lib/auth/jwt";
import { setSessionCookie } from "@/lib/auth/session";
import { fromThisSite } from "@/lib/ide-auth";
import { checkPasswordAttempt, retryAfter } from "@/lib/rate-limit";

const INVALID = "Invalid email or password";

/**
 * POST { login, authKey }: signs the browser in. `login` is an email or a username; `authKey` is
 * what the page derived from the password with the account's salt (POST ../prelogin). Athion
 * never receives the password, with one exception:
 *
 * An account from before (a bcrypt hash, not yet upgraded) answers 409 `{ upgrade: true }`. The
 * page then sends `{ login, authKey, password }` once: the password is checked against the bcrypt
 * hash, Athion checks that it derives the authKey sent, keeps a hash of the authKey and drops the
 * bcrypt one. That is the last time it sees the password (lib/auth/accounts.ts, upgradeLegacy).
 *
 * A login that names no account, an account with no password, and a wrong authKey all answer 401
 * "Invalid email or password". Checks count against the address's and the account's limits.
 */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = await request.json().catch(() => null);
  const login = readLogin(body?.login);
  const authKey: unknown = body?.authKey;
  const password: unknown = body?.password;
  if (!login || !isAuthKey(authKey)) {
    // A page from before this change posts { email, password }: it needs reloading.
    return NextResponse.json({ error: "Reload the page and sign in again." }, { status: 400 });
  }

  const account = await findAccount(login);
  const limit = checkPasswordAttempt(request, account?.email ?? login);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many login attempts. Try again later.", reason: "busy" }, { status: 429, headers: retryAfter(limit.retryAfterMs) });
  }

  let checked = await checkAuthKey(account, authKey);
  if (!checked.ok && checked.reason === "upgrade" && account) {
    if (typeof password !== "string" || !password) {
      return NextResponse.json({ error: "Athion is moving your account to its new sign-in.", upgrade: true }, { status: 409 });
    }
    const upgraded = await upgradeLegacy(account, authKey, password);
    if (!upgraded.ok && upgraded.reason === "mismatch") {
      return NextResponse.json({ error: "Your browser couldn't prepare the sign-in. Reload the page and try again." }, { status: 400 });
    }
    checked = upgraded.ok ? { ok: true, account: upgraded.account } : { ok: false, reason: "invalid" };
  }
  if (!checked.ok) return NextResponse.json({ error: INVALID }, { status: 401 });

  const user = checked.account;
  const token = await signToken(user.id);
  await setSessionCookie(token);
  return NextResponse.json({
    token,
    user: { id: user.id, email: user.email, displayName: user.displayName, username: user.username },
  });
}
