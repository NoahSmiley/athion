import { checkAuthKey, setVault } from "@/lib/auth/accounts";
import { isAuthKey, isDmVault } from "@/lib/auth/kdf";
import { accountFor, bodyOf, json, refusals, withoutFluxSecret } from "../shared";

/**
 * POST { email, authKey, dmVault, epoch } from Flux's server: stores the account's DM vault, the
 * first time a computer sets up DM keys (or the first time after a reset). It only ever sets a
 * vault where there is none; only a password change replaces one.
 *
 * 200 `{ epoch }`; 401 `{ reason: "invalid" }`; 409 `{ reason: "epoch", epoch }` when `epoch` isn't
 * the account's (a reset happened meanwhile: `epoch` is the current one); 409 `{ reason: "exists",
 * epoch }` when a vault is already set (two computers raced to make one: the loser fetches it with
 * confirm and uses it); 409 `{ reason: "upgrade" }`; 400 for a malformed vault or epoch; 429.
 */
export async function POST(request: Request) {
  const refused = withoutFluxSecret(request);
  if (refused) return refused;
  const body = await bodyOf(request);
  if (!body || !isAuthKey(body.authKey)) return refusals.bad("authKey must be 32 bytes in base64url.");
  if (!isDmVault(body.dmVault)) return refusals.bad('dmVault must be "v1.<iv>.<sealed>" as the contract describes.');
  const epoch = body.epoch;
  if (typeof epoch !== "number" || !Number.isSafeInteger(epoch) || epoch < 0) return refusals.bad("epoch must be a whole number.");
  const found = await accountFor(body, "email");
  if (!found.ok) return found.response;

  const checked = await checkAuthKey(found.account, body.authKey);
  if (!checked.ok) return checked.reason === "upgrade" ? refusals.upgrade() : refusals.invalid();
  const set = await setVault(checked.account, body.dmVault, epoch);
  if (set.ok) return json({ epoch: set.epoch });
  if (set.reason === "invalid") return refusals.invalid();
  return json(
    {
      error: set.reason === "epoch" ? "The password was reset since this computer signed in." : "The account already has a vault.",
      reason: set.reason,
      epoch: set.epoch,
    },
    409,
  );
}
