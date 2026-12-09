import { NextResponse } from "next/server";
import { checkKey, findAccount, readLogin, type Account, type KeyCheck } from "@/lib/auth/accounts";
import { hasAppSecret } from "@/lib/ide-auth";
import { checkAppPasswordAttempt, recordAppPasswordFailure, retryAfter } from "@/lib/rate-limit";

// Flux's server-to-server routes (docs/PASSWORD_VAULT.md, "Athion, Flux routes"). Every request
// carries Flux's app secret as `Authorization: Bearer <secret>` (IDE_APP_SECRET_FLUX here,
// ATHION_APP_SECRET in Flux), checked as the setup-code routes check it. Every refusal is
// `{ error, reason }`; the only 401 that isn't `reason: "invalid"` (a wrong key) is
// `reason: "app_secret"`. These routes check only the account's flux verifier: a webKey, which
// athion.me's pages derive, never signs in here.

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

/** The longest `clientAddress` taken. */
const MAX_CLIENT_ADDRESS = 64;

/**
 * The member's address as Flux saw it (`clientAddress`), used only to count requests by: null when
 * absent or empty, an error for anything that isn't a string of up to 64 characters.
 */
export function readClientAddress(body: Record<string, unknown> | null): { ok: true; value: string | null } | { ok: false; response: NextResponse } {
  const value = body?.clientAddress;
  if (value === undefined || value === null || value === "") return { ok: true, value: null };
  if (typeof value !== "string" || value.length > MAX_CLIENT_ADDRESS) {
    return { ok: false, response: refusals.bad(`clientAddress must be a string of up to ${MAX_CLIENT_ADDRESS} characters.`) };
  }
  return { ok: true, value };
}

/** A Flux session's id as sent: base64url of the SHA-256 of its session token, 43 characters. Opaque to Athion. */
const SESSION_RE = /^[A-Za-z0-9_-]{43}$/;

export type FluxCaller = {
  account: Account | null;
  /** Checks a fluxKey for the account; a wrong one counts as a failure (the account's, or the session's). */
  check: (key: string) => Promise<KeyCheck>;
};

/**
 * Who a key-checking request is about, and whether it may check a key now (rate-limit.ts,
 * checkAppPasswordAttempt): `field` is "login" (an email or a username, at sign-in, where there is
 * no session) or "email" (with the asking Flux `session`, which is required then, and `sealed`,
 * optional: true only when that session's computer is sealed in the account's latest key backup;
 * an unsealed session's wrong keys also count against the account's shared failures).
 */
export async function callerFor(
  body: Record<string, unknown>,
  field: "login" | "email",
): Promise<{ ok: true; caller: FluxCaller } | { ok: false; response: NextResponse }> {
  const login = readLogin(body[field]);
  if (!login || (field === "email" && !login.includes("@"))) {
    return { ok: false, response: refusals.bad(field === "email" ? "email must be an email address." : "login must be an email or a username.") };
  }
  let session: string | null = null;
  let sealed = false;
  if (field === "email") {
    if (typeof body.session !== "string" || !SESSION_RE.test(body.session)) {
      return { ok: false, response: refusals.bad("session must be the Flux session's id: 43 characters of base64url.") };
    }
    session = body.session;
    if (body.sealed !== undefined && typeof body.sealed !== "boolean") return { ok: false, response: refusals.bad("sealed must be true or false.") };
    sealed = body.sealed === true;
  }
  const address = readClientAddress(body);
  if (!address.ok) return address;
  const account = await findAccount(login);
  const bucket = account?.email ?? login;
  const limit = checkAppPasswordAttempt("flux", bucket, address.value, session, sealed);
  if (!limit.ok) return { ok: false, response: refusals.busy(limit.retryAfterMs) };
  return {
    ok: true,
    caller: {
      account,
      check: async (key) => {
        const checked = await checkKey(account, key, "flux");
        if (!checked.ok && checked.reason === "invalid") recordAppPasswordFailure("flux", bucket, session, sealed);
        return checked;
      },
    },
  };
}

/** 400 for a body that carries `webKeyHash`: a password set through Flux never sets athion.me's key. */
export function refusesWebKeyHash(body: Record<string, unknown> | null) {
  return body && "webKeyHash" in body ? refusals.bad("webKeyHash isn't taken: a password set through Flux leaves athion.me's key to athion.me.") : null;
}

/** The answer to a key that didn't check out: 409 upgrade, or 401 invalid. */
export const keyRefusal = (checked: Extract<KeyCheck, { ok: false }>) => (checked.reason === "upgrade" ? refusals.upgrade() : refusals.invalid());
