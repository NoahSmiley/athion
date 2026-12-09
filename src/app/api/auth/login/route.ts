import { NextResponse } from "next/server";
import { checkKey, findAccount, needsWebKey, readCredentials, readLogin, stateOf, upgradeLegacy, type Account } from "@/lib/auth/accounts";
import { isAuthKey } from "@/lib/auth/kdf";
import { signToken } from "@/lib/auth/jwt";
import { setSessionCookie } from "@/lib/auth/session";
import { issueWebKeyLink } from "@/lib/auth/web-key";
import { fromThisSite } from "@/lib/ide-auth";
import { sendMail, webKeyEmail } from "@/lib/mail";
import { checkPasswordAttempt, checkWebKeyEmailAttempt, recordPasswordFailure, retryAfter } from "@/lib/rate-limit";

const INVALID = "Invalid email or password";

/**
 * POST { login, authKey }: signs the browser in. `login` is an email or a username; `authKey` is
 * the webKey the page derived from the password with the account's salt (POST ../prelogin),
 * checked against the account's web verifier only (a fluxKey never signs in here). Athion never
 * receives the password, with one exception:
 *
 * An account from before (a bcrypt hash) answers 409 `{ upgrade: true }`. The page then shows one
 * screen: the old password, and a new one twice, checked against the password rules and required
 * to differ from the old. It derives the NEW password's keys with a fresh salt and sends
 * `{ login, password: <old>, salt, kdf, authKey: <new webKey>, fluxKeyHash: <new> }`: Athion checks
 * the old password against bcrypt, keeps verifiers of the new keys only, drops the vault (there is
 * none yet; the epoch goes up by one) and forgets the bcrypt hash (lib/auth/accounts.ts,
 * upgradeLegacy).
 *
 * An account whose password was last set through Flux has no web verifier (Flux can't set
 * athion.me's key). The page always sends the password's fluxKey too, `{ login, authKey, fluxKey }`,
 * and for such an account Athion checks the fluxKey against the flux verifier instead, then does
 * NOT sign in: it emails a one-use link (30 minutes) bound to SHA-256 of the webKey sent and
 * answers 202 `{ reason: "email_sent" }` (lib/auth/web-key.ts). The link's page finishes it. For
 * every other account the fluxKey is ignored. Emails: 10 per address and 3 per account an hour.
 *
 * A login that names no account, an account with no password, and a wrong key all answer 401
 * "Invalid email or password". Every check counts against the address; a wrong one, against the
 * account (rate-limit.ts).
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
  const bucket = account?.email ?? login;
  const limit = checkPasswordAttempt(request, bucket);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many login attempts. Try again later.", reason: "busy" }, { status: 429, headers: retryAfter(limit.retryAfterMs) });
  }

  let user: Account;
  if (account && stateOf(account) === "legacy") {
    if (typeof password !== "string" || !password) {
      return NextResponse.json({ error: "Choose a new password to go on.", upgrade: true }, { status: 409 });
    }
    const creds = readCredentials(body, "web");
    if (!creds.ok) return NextResponse.json({ error: "Reload the page and try again.", detail: creds.error }, { status: 400 });
    const upgraded = await upgradeLegacy(account, password, creds.credentials);
    if (!upgraded.ok) {
      recordPasswordFailure(bucket);
      return NextResponse.json({ error: "That isn't your current password." }, { status: 401 });
    }
    user = upgraded.account;
  } else if (account && needsWebKey(account)) {
    // The password was last set through Flux, which can't set athion.me's key: the fluxKey proves
    // the password here, and an emailed link (which Flux's server can't open) finishes it.
    const fluxKey: unknown = body?.fluxKey;
    const checked = isAuthKey(fluxKey) ? await checkKey(account, fluxKey, "flux") : null;
    if (!checked?.ok) {
      recordPasswordFailure(bucket);
      return NextResponse.json({ error: INVALID }, { status: 401 });
    }
    const emails = checkWebKeyEmailAttempt(request, account.email);
    if (!emails.ok) {
      return NextResponse.json({ error: "We've sent you a few links already. Try again later.", reason: "busy" }, { status: 429, headers: retryAfter(emails.retryAfterMs) });
    }
    const link = await issueWebKeyLink(account, authKey);
    await sendMail({ to: account.email, ...webKeyEmail(link) });
    return NextResponse.json(
      { error: "You changed your password in Flux. We emailed you a link to finish signing in here.", reason: "email_sent" },
      { status: 202 },
    );
  } else {
    const checked = await checkKey(account, authKey, "web");
    if (!checked.ok) {
      recordPasswordFailure(bucket);
      return NextResponse.json({ error: INVALID }, { status: 401 });
    }
    user = checked.account;
  }

  const token = await signToken(user.id);
  await setSessionCookie(token);
  return NextResponse.json({
    token,
    user: { id: user.id, email: user.email, displayName: user.displayName, username: user.username },
  });
}
