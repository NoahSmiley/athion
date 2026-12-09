import { checkAuthKey, vaultOf } from "@/lib/auth/accounts";
import { isAuthKey } from "@/lib/auth/kdf";
import { accountFor, bodyOf, json, refusals, withoutFluxSecret } from "../shared";

/**
 * POST { email, authKey } from Flux's server: "confirm it's you" before a key change, and how a
 * computer already signed in gets the vault. 200 `{ vault: { dmVault, epoch } }`; 401
 * `{ reason: "invalid" }`; 409 `{ reason: "upgrade" }` for an account not yet moved to the new
 * sign-in (as login answers); 429 `{ reason: "busy" }`.
 */
export async function POST(request: Request) {
  const refused = withoutFluxSecret(request);
  if (refused) return refused;
  const body = await bodyOf(request);
  if (!body || !isAuthKey(body.authKey)) return refusals.bad("authKey must be 32 bytes in base64url.");
  const found = await accountFor(body, "email");
  if (!found.ok) return found.response;

  const checked = await checkAuthKey(found.account, body.authKey);
  if (!checked.ok) return checked.reason === "upgrade" ? refusals.upgrade() : refusals.invalid();
  return json({ vault: vaultOf(checked.account) });
}
