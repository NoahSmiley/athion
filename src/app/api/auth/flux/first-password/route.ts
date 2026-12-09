import { readCredentials, readLogin } from "@/lib/auth/accounts";
import { checkAppFirstPasswordAttempt } from "@/lib/rate-limit";
import { chooseFirstPassword, isHexDigest, sha256Hex } from "@/lib/setup-codes";
import { bodyOf, json, readClientAddress, refusals, refusesWebKeyHash, withoutFluxSecret } from "../shared";

/**
 * POST { email, passwordToken, salt, kdf, authKey, clientAddress? } from Flux's server:
 * a member who joined with a setup code in Flux chooses their first password there, before DM keys
 * are set up. `email` is the account Flux's session is for. `passwordToken` is the CREDENTIAL (hex
 * SHA-256 of the token the app keeps); Athion holds only the commitment, hex SHA-256 of the
 * credential, from the code's redemption (POST ../../setup-code/redeem), and accepts when
 * SHA-256(passwordToken) is that account's commitment. The app checked the password rules and
 * derived authKey (fluxKey) from the new password with a fresh salt. Only the flux verifier is set:
 * athion.me's key is finished on the member's first sign-in there, by email (a body with
 * `webKeyHash` is refused, 400). Works once, and only while the account has no password; the
 * commitment is then deleted.
 *
 * 200 `{ member: { id, email, displayName, username } }`; 410 `{ reason: "invalid" }` for a
 * credential that matches no usable commitment of that email's account (or no email: then nothing
 * is spent); 409 `{ reason: "has_password" }`; 400 for malformed credentials; 429.
 */
export async function POST(request: Request) {
  const refused = withoutFluxSecret(request);
  if (refused) return refused;
  const body = await bodyOf(request);
  const address = readClientAddress(body);
  if (!address.ok) return address.response;
  const limit = checkAppFirstPasswordAttempt("flux", address.value);
  if (!limit.ok) return refusals.busy(limit.retryAfterMs);
  const gone = () => json({ error: "This link no longer works. Sign in with your password, or ask for a new code.", reason: "invalid" }, 410);
  const slipped = refusesWebKeyHash(body);
  if (slipped) return slipped;
  const email = readLogin(body?.email);
  if (!email || !email.includes("@") || !isHexDigest(body?.passwordToken)) return gone();
  const creds = readCredentials(body, "flux");
  if (!creds.ok) return refusals.bad(creds.error);

  const result = await chooseFirstPassword(sha256Hex(body.passwordToken), creds.credentials, email);
  if (!result.ok) {
    return result.reason === "has_password"
      ? json({ error: "You've already chosen a password. Sign in with it.", reason: "has_password" }, 409)
      : gone();
  }
  const m = result.member;
  return json({ member: { id: m.id, email: m.email, displayName: m.name, username: m.username } });
}
