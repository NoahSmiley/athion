import { checkAuthKey, memberOf, vaultOf } from "@/lib/auth/accounts";
import { isAuthKey } from "@/lib/auth/kdf";
import { accountFor, bodyOf, json, refusals, withoutFluxSecret } from "../shared";

/**
 * POST { login, authKey } from Flux's server: a member signs in to Flux with their Athion password
 * (the app derived authKey from it; neither server sees the password). 200 `{ member: { id, email,
 * displayName, username }, vault: { dmVault, epoch } }`; 401 `{ reason: "invalid" }` for a wrong
 * key, a login that names no account, or an account without a password; 409 `{ reason: "upgrade" }`
 * for an account that hasn't signed in on athion.me since Athion stopped receiving passwords
 * (only that sign-in can move it over); 429 `{ reason: "busy" }` past the limits.
 */
export async function POST(request: Request) {
  const refused = withoutFluxSecret(request);
  if (refused) return refused;
  const body = await bodyOf(request);
  if (!body || !isAuthKey(body.authKey)) return refusals.bad("authKey must be 32 bytes in base64url.");
  const found = await accountFor(body, "login");
  if (!found.ok) return found.response;

  const checked = await checkAuthKey(found.account, body.authKey);
  if (!checked.ok) return checked.reason === "upgrade" ? refusals.upgrade() : refusals.invalid();
  return json({ member: memberOf(checked.account), vault: vaultOf(checked.account) });
}
