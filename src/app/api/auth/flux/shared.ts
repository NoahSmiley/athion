import { NextResponse } from "next/server";
import { checkKey, findAccount, readLogin, type Account, type KeyCheck } from "@/lib/auth/accounts";
import { hasAppSecret } from "@/lib/ide-auth";
import { checkAppPasswordAttempt, recordAppPasswordFailure, recordAppPasswordSuccess, retryAfter } from "@/lib/rate-limit";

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
  // Flux then moves the account over with the same password (../upgrade); apps from before Flux
  // 0.8.5 say to sign in on athion.me once, which does the same there.
  upgrade: () => json({ error: "This account moves to Athion's new sign-in with its password.", reason: "upgrade" }, 409),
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
  /** Checks a fluxKey for the account; a wrong one counts as a failure (the account's, or the keyholder's), a right one marks the session as seen to pass. */
  check: (key: string) => Promise<KeyCheck>;
  /** Counts a failure where a wrong key would (the upgrade's wrong password). */
  fail: () => void;
  /** Counts a pass where a right key would. */
  pass: () => void;
};

/** What a session check says about its session, as Flux sends it; refused (400) when malformed. */
type SessionFacts = { session: string; sealed: boolean; proven: boolean; device: string | null };

function readSessionFacts(body: Record<string, unknown>): { ok: true; facts: SessionFacts } | { ok: false; response: NextResponse } {
  const bad = (error: string) => ({ ok: false as const, response: refusals.bad(error) });
  if (typeof body.session !== "string" || !SESSION_RE.test(body.session)) return bad("session must be the Flux session's id: 43 characters of base64url.");
  for (const flag of ["sealed", "proven"] as const) {
    if (body[flag] !== undefined && typeof body[flag] !== "boolean") return bad(`${flag} must be true or false.`);
  }
  const sealed = body.sealed === true;
  let device: string | null = null;
  if (body.device !== undefined) {
    if (typeof body.device !== "string" || !SESSION_RE.test(body.device)) return bad("device must be base64url of the SHA-256 of the computer's id: 43 characters.");
    if (!sealed) return bad("device is sent only with sealed: true.");
    device = body.device;
  }
  return { ok: true, facts: { session: body.session, sealed, proven: body.proven === true, device } };
}

/**
 * Who a key-checking request is about, and whether it may check a key now (rate-limit.ts,
 * checkAppPasswordAttempt): `field` is "login" (an email or a username, at sign-in, where there is
 * no session) or "email" (with the asking Flux `session`, which is required then, and optionally
 * `sealed: true` when the session's computer is sealed in the account's latest key backup, with
 * that computer's `device`, and `proven: true` when the session proved the password). A sealed or
 * proven session is a keyholder, with failures of its own; anything else shares the account's.
 */
export async function callerFor(
  body: Record<string, unknown>,
  field: "login" | "email",
): Promise<{ ok: true; caller: FluxCaller } | { ok: false; response: NextResponse }> {
  const login = readLogin(body[field]);
  if (!login || (field === "email" && !login.includes("@"))) {
    return { ok: false, response: refusals.bad(field === "email" ? "email must be an email address." : "login must be an email or a username.") };
  }
  let facts: SessionFacts | null = null;
  if (field === "email") {
    const read = readSessionFacts(body);
    if (!read.ok) return read;
    facts = read.facts;
  }
  const address = readClientAddress(body);
  if (!address.ok) return address;
  const account = await findAccount(login);
  const bucket = account?.email ?? login;
  const s = facts ?? { session: null, sealed: false, proven: false, device: null };
  const limit = checkAppPasswordAttempt("flux", bucket, address.value, s.session, s.sealed, s.proven, s.device);
  if (!limit.ok) return { ok: false, response: refusals.busy(limit.retryAfterMs) };
  const fail = () => recordAppPasswordFailure("flux", bucket, s.session, s.sealed, s.proven, s.device, address.value);
  // A right key from a session: Athion has seen it (and its device) pass, so the account's
  // keyholder caps never hold it off (rate-limit.ts, recordAppPasswordSuccess).
  const pass = () => recordAppPasswordSuccess("flux", bucket, s.session, s.sealed, s.proven, s.device);
  return {
    ok: true,
    caller: {
      account,
      check: async (key) => {
        const checked = await checkKey(account, key, "flux");
        if (!checked.ok && checked.reason === "invalid") fail();
        if (checked.ok) pass();
        return checked;
      },
      fail,
      pass,
    },
  };
}

/** 400 for a body that carries `webKeyHash`: a password set through Flux never sets athion.me's key. */
export function refusesWebKeyHash(body: Record<string, unknown> | null) {
  return body && "webKeyHash" in body ? refusals.bad("webKeyHash isn't taken: a password set through Flux leaves athion.me's key to athion.me.") : null;
}

/** The answer to a key that didn't check out: 409 upgrade, or 401 invalid. */
export const keyRefusal = (checked: Extract<KeyCheck, { ok: false }>) => (checked.reason === "upgrade" ? refusals.upgrade() : refusals.invalid());
