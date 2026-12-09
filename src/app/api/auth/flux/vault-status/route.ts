import { findAccount, readLogin, stateOf } from "@/lib/auth/accounts";
import { checkAppStatusAttempt } from "@/lib/rate-limit";
import { bodyOf, json, readClientAddress, refusals, withoutFluxSecret } from "../shared";

/**
 * POST { email, clientAddress? } from Flux's server: the account's vault epoch and whether a vault
 * is stored, without a password. Flux asks for a session of that account (it learned the email
 * from its own session) on every start, reconnect and every 10 minutes, and before a sign-in that
 * doesn't use the password, so every computer learns that the vault was dropped (a password
 * change, a reset, the upgrade) and asks for the new password before anything is lost.
 *
 * 200 `{ epoch, vault, noPassword }` (vault: whether one is stored; noPassword: the account has
 * no password of any kind, accounts.ts's "none", so Flux asks its member for a setup code to
 * choose one with); an email Athion doesn't know answers the same as an account with a password
 * that never had a vault, 200 `{ epoch: 0, vault: false, noPassword: false }`; 400
 * `{ reason: "bad_request" }`; 401 `{ reason: "app_secret" }`; 429 `{ reason: "busy" }`
 * (rate-limit.ts, checkAppStatusAttempt).
 */
export async function POST(request: Request) {
  const refused = withoutFluxSecret(request);
  if (refused) return refused;
  const body = await bodyOf(request);
  const email = readLogin(body?.email);
  if (!email || !email.includes("@")) return refusals.bad("email must be an email address.");
  const address = readClientAddress(body);
  if (!address.ok) return address.response;
  const limit = checkAppStatusAttempt("flux", email, address.value);
  if (!limit.ok) return refusals.busy(limit.retryAfterMs);

  const account = await findAccount(email);
  return json({ epoch: account?.dmVaultEpoch ?? 0, vault: !!account?.dmVault, noPassword: !!account && stateOf(account) === "none" });
}
