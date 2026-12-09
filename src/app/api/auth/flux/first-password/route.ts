import { readCredentials } from "@/lib/auth/accounts";
import { checkRateLimit } from "@/lib/rate-limit";
import { chooseFirstPassword, isHexDigest } from "@/lib/setup-codes";
import { bodyOf, json, refusals, withoutFluxSecret } from "../shared";

/**
 * POST { passwordToken, salt, kdf, authKey } from Flux's server: a member who joined with a setup
 * code in Flux chooses their first password there, before DM keys are set up. `passwordToken` is
 * the SHA-256 (hex) the app's setup-code redemption registered (POST ../../setup-code/redeem);
 * the app checked the password rules and derived the authKey with a fresh salt. Works once, and
 * only while the account has no password.
 *
 * 200 `{ member: { id, email, displayName, username } }`; 410 `{ reason: "invalid" }` for a token
 * that is unknown, used or expired; 409 `{ reason: "has_password" }`; 400 for malformed credentials.
 */
export async function POST(request: Request) {
  const refused = withoutFluxSecret(request);
  if (refused) return refused;
  const limit = checkRateLimit("first-password:app:flux", 120, 60_000);
  if (!limit.ok) return refusals.busy(limit.retryAfterMs);
  const body = await bodyOf(request);
  const gone = () => json({ error: "This link no longer works. Sign in with your password, or ask for a new code.", reason: "invalid" }, 410);
  if (!isHexDigest(body?.passwordToken)) return gone();
  const creds = readCredentials(body);
  if (!creds.ok) return refusals.bad(creds.error);

  const result = await chooseFirstPassword(body.passwordToken, creds.credentials);
  if (!result.ok) {
    return result.reason === "has_password"
      ? json({ error: "You've already chosen a password. Sign in with it.", reason: "has_password" }, 409)
      : gone();
  }
  const m = result.member;
  return json({ member: { id: m.id, email: m.email, displayName: m.name, username: m.username } });
}
