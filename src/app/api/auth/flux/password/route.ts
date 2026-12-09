import { db } from "@/lib/db";
import { memberEvents } from "@/lib/db/schema";
import { changePassword, readCredentials } from "@/lib/auth/accounts";
import { isAuthKey } from "@/lib/auth/kdf";
import { bodyOf, callerFor, json, keyRefusal, refusals, withoutFluxSecret } from "../shared";

/**
 * POST { email, oldAuthKey, salt, kdf, authKey, webKeyHash, session, clientAddress? } from Flux's
 * server: a member changes their password in Flux. The app derived oldAuthKey (the current
 * password's fluxKey) and, from the new password with a fresh salt, authKey (its fluxKey) and
 * webKeyHash (SHA-256 of its webKey), and checked the password rules. Both verifiers are set from
 * the new keys; the DM vault is DROPPED and the epoch goes up by one (the changing computer, if it
 * holds the keys, makes a new vault at the new epoch at once; every other one moves its keys).
 *
 * 200 `{ epoch }` (the new one); 401 `{ reason: "invalid" }` when oldAuthKey isn't the current
 * password's; 409 `{ reason: "upgrade" }`; 409 `{ reason: "changed" }` if the password changed
 * while this was checked; 400 `{ reason: "bad_request" }`; 429.
 */
export async function POST(request: Request) {
  const refused = withoutFluxSecret(request);
  if (refused) return refused;
  const body = await bodyOf(request);
  const creds = readCredentials(body, "flux");
  if (!body || !creds.ok) return refusals.bad(creds.ok ? "The body must be a JSON object." : creds.error);
  if (!isAuthKey(body.oldAuthKey)) return refusals.bad("oldAuthKey must be 32 bytes in base64url.");
  const found = await callerFor(body, "email");
  if (!found.ok) return found.response;

  const checked = await found.caller.check(body.oldAuthKey);
  if (!checked.ok) return keyRefusal(checked);
  const changed = await changePassword(checked.account, creds.credentials, "flux");
  if (!changed.ok) return json({ error: changed.error, reason: changed.reason }, changed.status);
  await db.insert(memberEvents).values({ userId: checked.account.id, actorId: checked.account.id, kind: "password", detail: "flux" });
  return json({ epoch: changed.epoch });
}
