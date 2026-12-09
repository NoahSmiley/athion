import { db } from "@/lib/db";
import { memberEvents } from "@/lib/db/schema";
import { changePassword, checkAuthKey, readCredentials } from "@/lib/auth/accounts";
import { isAuthKey, isDmVault } from "@/lib/auth/kdf";
import { accountFor, bodyOf, json, refusals, withoutFluxSecret } from "../shared";

/**
 * POST { email, oldAuthKey, salt, kdf, authKey, dmVault } from Flux's server: a member changes
 * their password in Flux. The app derived oldAuthKey from the current password and authKey from
 * the new one with a fresh salt, checked the password rules, and rewrapped the vault: opened with
 * the old unlockKey, sealed with the new. `dmVault` is required when the account has a vault and
 * refused when it has none (null or left out then). The Flux key backup is untouched.
 *
 * 200 `{ ok }`; 401 `{ reason: "invalid" }` when oldAuthKey isn't the current password's; 400
 * `{ reason: "bad_request" | "vault_required" | "no_vault" }`; 409 `{ reason: "upgrade" }`; 409
 * `{ reason: "changed" }` if the password or vault changed while this was checked; 429.
 */
export async function POST(request: Request) {
  const refused = withoutFluxSecret(request);
  if (refused) return refused;
  const body = await bodyOf(request);
  const creds = readCredentials(body);
  if (!body || !creds.ok) return refusals.bad(creds.ok ? "The body must be a JSON object." : creds.error);
  if (!isAuthKey(body.oldAuthKey)) return refusals.bad("oldAuthKey must be 32 bytes in base64url.");
  const sent = body.dmVault ?? null;
  if (sent !== null && !isDmVault(sent)) return refusals.bad('dmVault must be "v1.<iv>.<sealed>", or null.');
  const found = await accountFor(body, "email");
  if (!found.ok) return found.response;

  const checked = await checkAuthKey(found.account, body.oldAuthKey);
  if (!checked.ok) return checked.reason === "upgrade" ? refusals.upgrade() : refusals.invalid();
  const changed = await changePassword(checked.account, creds.credentials, sent as string | null);
  if (!changed.ok) return json({ error: changed.error, reason: changed.reason }, changed.status);
  await db.insert(memberEvents).values({ userId: checked.account.id, actorId: checked.account.id, kind: "password", detail: "flux" });
  return json({ ok: true });
}
