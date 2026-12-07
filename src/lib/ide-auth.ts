import { createHash, randomBytes } from "crypto";

/** How long a sign-in code stays usable, and how long the app's token lives after that. */
export const CODE_TTL_MS = 10 * 60 * 1000;

/** Apps that may ask to sign in. Only these names are shown on the approval page. */
export const IDE_APPS: Record<string, string> = { flux: "Flux" };

export const newSecret = () => randomBytes(32).toString("hex");

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Codes are 64 hex characters; anything else is rejected before touching the database. */
export const isCode = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);

/** Password checks a re-auth code allows; when they're used up without a match, the code is dead. */
export const REAUTH_MAX_ATTEMPTS = 5;

/** The longest phrase an app may give for what the person is confirming, in characters. */
export const REAUTH_ACTION_MAX = 80;

// Control characters, invisible formatting (bidi overrides, zero-width marks), lone
// surrogates and line separators. None belong in a one-line phrase, and some could make
// the approval page read differently from what was stored.
const UNSAFE_TEXT = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u;

export type InitiateBody = { ok: true; reauthAction: string | null } | { ok: false; error: string };

/**
 * The body of POST /api/auth/ide/initiate. None (or one without `reauth`) starts a sign-in,
 * as before. {"reauth": {"action": "<phrase>"}} starts a re-auth code: the approval page
 * names the action and asks for the account's password. The phrase is plain text, trimmed,
 * at most REAUTH_ACTION_MAX characters, with no control characters anywhere in it.
 */
export function parseInitiateBody(raw: string): InitiateBody {
  if (!raw.trim()) return { ok: true, reauthAction: null };
  if (raw.length > 4096) return { ok: false, error: "The request body is too large." };

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return { ok: false, error: "The request body must be JSON." };
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, error: "The request body must be a JSON object." };
  }

  const reauth = (body as { reauth?: unknown }).reauth;
  if (reauth === undefined || reauth === null) return { ok: true, reauthAction: null };
  if (typeof reauth !== "object" || Array.isArray(reauth)) {
    return { ok: false, error: "reauth must be an object with an action." };
  }
  const action = (reauth as { action?: unknown }).action;
  if (typeof action !== "string") return { ok: false, error: "reauth.action must be a string." };
  if (UNSAFE_TEXT.test(action)) return { ok: false, error: "reauth.action can't contain control characters." };
  const phrase = action.trim();
  if (!phrase) return { ok: false, error: "reauth.action is empty." };
  if ([...phrase].length > REAUTH_ACTION_MAX) {
    return { ok: false, error: `reauth.action can be at most ${REAUTH_ACTION_MAX} characters.` };
  }
  return { ok: true, reauthAction: phrase };
}

/**
 * Whether a browser request came from athion.me's own pages. The session cookie is
 * SameSite=Lax, so other sites can't post with it; checking the origin as well keeps it
 * that way if the cookie settings ever change. The origin is compared with the Host the
 * browser sent (Caddy passes it through), not request.url: behind the proxy request.url
 * is always localhost:3000. Requests without an Origin header (not sent by a page) pass.
 */
export function fromThisSite(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}
