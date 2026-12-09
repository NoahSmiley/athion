import { vaultOf } from "@/lib/auth/accounts";
import { isAuthKey } from "@/lib/auth/kdf";
import { bodyOf, callerFor, json, keyRefusal, refusals, withoutFluxSecret } from "../shared";

/**
 * POST { email, authKey, session, sealed?, proven?, device?, clientAddress? } from Flux's server: "confirm it's you" before a
 * key change, and how a computer already signed in gets the vault. `authKey` is the fluxKey;
 * `session` the asking Flux session's id. 200 `{ vault: { dmVault, epoch } }`; 401
 * `{ reason: "invalid" }`; 409 `{ reason: "upgrade" }`; 400; 429 `{ reason: "busy" }`. A wrong key
 * counts against this session's failures for the account only.
 */
export async function POST(request: Request) {
  const refused = withoutFluxSecret(request);
  if (refused) return refused;
  const body = await bodyOf(request);
  if (!body || !isAuthKey(body.authKey)) return refusals.bad("authKey must be 32 bytes in base64url.");
  const found = await callerFor(body, "email");
  if (!found.ok) return found.response;

  const checked = await found.caller.check(body.authKey);
  if (!checked.ok) return keyRefusal(checked);
  return json({ vault: vaultOf(checked.account) });
}
