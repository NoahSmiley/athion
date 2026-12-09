import { replaceVault } from "@/lib/auth/accounts";
import { isAuthKey, isDmVault } from "@/lib/auth/kdf";
import { bodyOf, callerFor, json, keyRefusal, refusals, withoutFluxSecret } from "../shared";

/**
 * POST { email, authKey, dmVault, current, session, sealed?, proven?, device?, clientAddress? } from Flux's server: a key
 * change (removing a computer, starting over) replaces the vault with one holding a new V, which
 * the computer making the change seals the new backup key with in the same step. A compare-and-swap:
 * it happens only while the stored vault is exactly `current` (the vault string being replaced).
 * The epoch stays: it counts drops, which make every computer move its keys and end Flux sessions;
 * a replacement needs neither (docs/PASSWORD_VAULT.md, "The vault and its epoch").
 *
 * 200 `{ epoch }` (unchanged); 409 `{ reason: "changed", epoch }` when the stored vault isn't
 * `current` (none stored included); 401 `{ reason: "invalid" }`; 409 `{ reason: "upgrade" }`; 400;
 * 429.
 */
export async function POST(request: Request) {
  const refused = withoutFluxSecret(request);
  if (refused) return refused;
  const body = await bodyOf(request);
  if (!body || !isAuthKey(body.authKey)) return refusals.bad("authKey must be 32 bytes in base64url.");
  if (!isDmVault(body.dmVault)) return refusals.bad('dmVault must be "v1.<iv>.<sealed>" as the contract describes.');
  if (!isDmVault(body.current)) return refusals.bad("current must be the vault being replaced, as stored.");
  const found = await callerFor(body, "email");
  if (!found.ok) return found.response;

  const checked = await found.caller.check(body.authKey);
  if (!checked.ok) return keyRefusal(checked);
  const replaced = await replaceVault(checked.account, body.dmVault, body.current);
  if (replaced.ok) return json({ epoch: replaced.epoch });
  if (replaced.reason === "invalid") return refusals.invalid();
  return json({ error: "The vault isn't the one this computer had; fetch it again.", reason: "changed", epoch: replaced.epoch }, 409);
}
