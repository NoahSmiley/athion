import { prelogin, readLogin } from "@/lib/auth/accounts";
import { checkPreloginAttempt } from "@/lib/rate-limit";
import { bodyOf, json, refusals, withoutFluxSecret } from "../shared";

/**
 * POST { login } from Flux's server: `{ salt, kdf }` to derive the account's authKey with, as
 * athion.me's own pre-login answers (a login that names no account gets a salt all the same, so
 * the answer says nothing about whether it exists). 300 a minute for Flux as a whole.
 */
export async function POST(request: Request) {
  const refused = withoutFluxSecret(request);
  if (refused) return refused;
  const limit = checkPreloginAttempt(request, "flux");
  if (!limit.ok) return refusals.busy(limit.retryAfterMs);
  const body = await bodyOf(request);
  const login = readLogin(body?.login);
  if (!login) return refusals.bad("login must be an email or a username.");
  return json(await prelogin(login));
}
