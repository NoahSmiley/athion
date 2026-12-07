import { createHash, randomBytes, timingSafeEqual } from "crypto";

/** How long a sign-in code stays usable, and how long the app's token lives after that. */
export const CODE_TTL_MS = 10 * 60 * 1000;

/** Apps that may ask to sign in. Only these names are shown on the approval page. */
export const IDE_APPS: Readonly<Record<string, string>> = { flux: "Flux" };

/**
 * The name of an app that may ask to sign in, from an id a request gave (the page's ?app=).
 * Only IDE_APPS's own entries count: "toString" or "__proto__" is no app.
 */
export function ideAppName(app: unknown): string | null {
  return typeof app === "string" && Object.hasOwn(IDE_APPS, app) ? IDE_APPS[app] : null;
}

export const newSecret = () => randomBytes(32).toString("hex");

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Codes are 64 hex characters; anything else is rejected before touching the database. */
export const isCode = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);

/** Password checks a re-auth code allows; when they're used up without a match, the code is dead. */
export const REAUTH_MAX_ATTEMPTS = 5;

/**
 * Apps that may ask a member to confirm it's them (re-auth codes), and what for. Only the
 * app's server can start one: it shows the app's secret, which Athion reads from `secretEnv`.
 * The approval page takes the app's name and the action's words from here, never from the
 * request or the link: "Flux wants to confirm it's you to remove a computer."
 */
export const REAUTH_APPS: Readonly<Record<string, ReauthApp>> = {
  flux: {
    name: "Flux",
    secretEnv: "IDE_APP_SECRET_FLUX",
    actions: {
      setup: "set up your encryption key",
      "start-over": "start over with a new encryption key",
      remove: "remove a computer",
    },
  },
};

export type ReauthApp = { name: string; secretEnv: string; actions: Readonly<Record<string, string>> };

/** What a re-auth code is for: an app and one of its actions, both ids in REAUTH_APPS. */
export type Reauth = { app: string; action: string };

/** An app's entry in REAUTH_APPS. Only its own entries count: "__proto__" or "toString" is no app. */
export function reauthApp(app: unknown): ReauthApp | null {
  return typeof app === "string" && Object.hasOwn(REAUTH_APPS, app) ? REAUTH_APPS[app] : null;
}

/** The words for one of an app's actions, or null if REAUTH_APPS doesn't list it. */
export function reauthPhrase(app: unknown, action: unknown): string | null {
  const entry = reauthApp(app);
  return entry && typeof action === "string" && Object.hasOwn(entry.actions, action) ? entry.actions[action] : null;
}

/** An app secret shorter than this counts as not set (openssl rand -hex 32 makes 64 characters). */
export const MIN_APP_SECRET_LENGTH = 32;

const warnedShort = new Set<string>();

/**
 * Whether a request carries `app`'s secret, as `Authorization: Bearer <secret>`. Never when
 * the app's environment variable is unset or shorter than MIN_APP_SECRET_LENGTH. The two are
 * compared as SHA-256 digests in constant time, so neither the secret nor its length shows.
 */
export function hasAppSecret(request: Request, app: string): boolean {
  const entry = reauthApp(app);
  if (!entry) return false;
  const secret = process.env[entry.secretEnv] ?? "";
  if (secret.length < MIN_APP_SECRET_LENGTH) {
    if (secret && !warnedShort.has(entry.secretEnv)) {
      warnedShort.add(entry.secretEnv);
      console.error(`${entry.secretEnv} is shorter than ${MIN_APP_SECRET_LENGTH} characters, so ${entry.name} can't start re-auth codes`);
    }
    return false;
  }
  const shown = /^Bearer[ \t]+(\S+)[ \t]*$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!shown) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(shown), digest(secret));
}

/**
 * The app whose secret a request shows, or null. Every app's secret is checked, each in
 * constant time, whichever matches.
 */
export function appShowingSecret(request: Request): string | null {
  let found: string | null = null;
  for (const app of Object.keys(REAUTH_APPS)) {
    if (hasAppSecret(request, app) && found === null) found = app;
  }
  return found;
}

/** Codes one address may start a minute, unless it shows an app's secret. */
export const INITIATE_PER_ADDRESS_PER_MINUTE = 30;

/**
 * Codes an app's own server may start a minute, sign-ins and re-auth codes together. They are
 * counted per app, not per address: every sign-in and approval of the app's members comes
 * from its one server. 300 is ten times one address's limit: one code per person, with room
 * for retries, lets a few hundred people start signing in or confirming within the same
 * minute (everyone at once after a forced sign-out, say), and more spread over a few minutes.
 * A code lives ten minutes, so an app has at most 3,000 open at once, which also bounds what a
 * leaked secret can start before it is changed.
 */
export const APP_INITIATE_PER_MINUTE = 300;

export type InitiateBody = { ok: true; reauth: Reauth | null } | { ok: false; error: string };

/**
 * The body of POST /api/auth/ide/initiate. None (or one without `reauth`) starts a sign-in,
 * as before. {"reauth": {"app": "<id>", "action": "<id>"}} starts a re-auth code for one of
 * the app's actions in REAUTH_APPS (the route also wants the app's secret). Anything else is
 * refused: an app names an action from the list, and Athion has the words for it.
 */
export function parseInitiateBody(raw: string): InitiateBody {
  if (!raw.trim()) return { ok: true, reauth: null };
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
  if (reauth === undefined || reauth === null) return { ok: true, reauth: null };
  if (typeof reauth !== "object" || Array.isArray(reauth)) {
    return { ok: false, error: "reauth must be an object with an app and an action." };
  }
  const { app, action } = reauth as { app?: unknown; action?: unknown };
  if (!reauthApp(app)) return { ok: false, error: "reauth.app isn't an app that can ask for this." };
  if (reauthPhrase(app, action) === null) return { ok: false, error: "reauth.action isn't one of that app's actions." };
  return { ok: true, reauth: { app: app as string, action: action as string } };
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
