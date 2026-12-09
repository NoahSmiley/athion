import { NextResponse } from "next/server";
import { findAccount, readLogin, type Account } from "@/lib/auth/accounts";
import { hasAppSecret } from "@/lib/ide-auth";
import { checkAppPasswordAttempt, retryAfter } from "@/lib/rate-limit";

// Flux's server-to-server routes (docs/PASSWORD_VAULT.md, section 5). Every request carries Flux's
// app secret as `Authorization: Bearer <secret>` (IDE_APP_SECRET_FLUX here, ATHION_APP_SECRET in
// Flux), checked as the setup-code routes check it. Every refusal is `{ error, reason }`.

export const json = (body: Record<string, unknown>, status = 200, headers?: Record<string, string>) =>
  NextResponse.json(body, { status, headers: { "cache-control": "no-store", ...headers } });

/** 401 unless the request shows Flux's secret; null when it does. */
export function withoutFluxSecret(request: Request): NextResponse | null {
  if (hasAppSecret(request, "flux")) return null;
  return json({ error: "Only the app's own server can ask this.", reason: "app_secret" }, 401, { "www-authenticate": "Bearer" });
}

export const refusals = {
  invalid: () => json({ error: "Invalid email or password", reason: "invalid" }, 401),
  upgrade: () => json({ error: "Sign in once on athion.me, then come back.", reason: "upgrade" }, 409),
  busy: (retryAfterMs: number) => json({ error: "Too many tries. Try again later.", reason: "busy" }, 429, retryAfter(retryAfterMs)),
  bad: (error: string) => json({ error, reason: "bad_request" }, 400),
};

/** The request's JSON body as an object, or null. */
export async function bodyOf(request: Request): Promise<Record<string, unknown> | null> {
  const body = await request.json().catch(() => null);
  return typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
}

/**
 * The account a request names and whether it may check a key for it now: per account (shared with
 * athion.me's sign-in) and for Flux as a whole. `field` is "login" (an email or a username) or
 * "email" (an email only: what Flux provisions accounts by).
 */
export async function accountFor(
  body: Record<string, unknown>,
  field: "login" | "email",
): Promise<{ ok: true; account: Account | null } | { ok: false; response: NextResponse }> {
  const login = readLogin(body[field]);
  if (!login || (field === "email" && !login.includes("@"))) {
    return { ok: false, response: refusals.bad(field === "email" ? "email must be an email address." : "login must be an email or a username.") };
  }
  const account = await findAccount(login);
  const limit = checkAppPasswordAttempt("flux", account?.email ?? login);
  if (!limit.ok) return { ok: false, response: refusals.busy(limit.retryAfterMs) };
  return { ok: true, account };
}
