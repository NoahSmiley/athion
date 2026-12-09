import { findAccount, readLogin } from "@/lib/auth/accounts";
import { checkAppStatusAttempt } from "@/lib/rate-limit";
import { bodyOf, json, readClientAddress, refusals, withoutFluxSecret } from "../shared";

/**
 * POST { email, clientAddress? } from Flux's server: whether the account's DM vault is still the
 * one Flux's computers hold, without a password. Flux asks for a session of that account (it
 * learned the email from its own session) on every start, reconnect and every 10 minutes, so that
 * after a reset by email every computer still holding the keys asks for the new password before
 * anything is lost. Only metadata: the epoch moves on, and the vault goes, whenever the password
 * is replaced without the old one.
 *
 * 200 `{ epoch, vault }` (vault: whether one is stored); 404 `{ reason: "unknown" }` for no account
 * with that email; 400 `{ reason: "bad_request" }`; 401 `{ reason: "app_secret" }`; 429
 * `{ reason: "busy" }` (rate-limit.ts, checkAppStatusAttempt).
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
  if (!account) return json({ error: "No account has that email.", reason: "unknown" }, 404);
  return json({ epoch: account.dmVaultEpoch, vault: account.dmVault !== null });
}
