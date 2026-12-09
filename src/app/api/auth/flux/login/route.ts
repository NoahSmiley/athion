import { memberOf, vaultOf } from "@/lib/auth/accounts";
import { isAuthKey } from "@/lib/auth/kdf";
import { bodyOf, callerFor, json, keyRefusal, refusals, withoutFluxSecret } from "../shared";

/**
 * POST { login, authKey, clientAddress? } from Flux's server: a member signs in to Flux with their
 * Athion password. `authKey` is the fluxKey the app derived (neither server sees the password),
 * checked against the account's flux verifier. 200 `{ member: { id, email, displayName,
 * username }, vault: { dmVault, epoch } }`; 401 `{ reason: "invalid" }` for a wrong key, a login
 * that names no account, or an account without a password; 409 `{ reason: "upgrade" }` for an
 * account from before (only athion.me's upgrade moves it over); 429 `{ reason: "busy" }`. A wrong
 * key counts against the account's sign-in failures (no session here).
 */
export async function POST(request: Request) {
  const refused = withoutFluxSecret(request);
  if (refused) return refused;
  const body = await bodyOf(request);
  if (!body || !isAuthKey(body.authKey)) return refusals.bad("authKey must be 32 bytes in base64url.");
  const found = await callerFor(body, "login");
  if (!found.ok) return found.response;

  const checked = await found.caller.check(body.authKey);
  if (!checked.ok) return keyRefusal(checked);
  return json({ member: memberOf(checked.account), vault: vaultOf(checked.account) });
}
