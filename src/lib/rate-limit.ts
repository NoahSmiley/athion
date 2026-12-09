// In-memory rate limiter. Resets when the process restarts. Good enough for
// low-traffic abuse prevention; replace with Redis if we ever scale.
//
// No imports: src/lib/review7-ratelimit.test.ts loads this file with plain `node --test`.

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

export type Limit = { ok: boolean; retryAfterMs: number };

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
): { ok: boolean; remaining: number; retryAfterMs: number } {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: maxRequests - 1, retryAfterMs: 0 };
  }
  if (b.count >= maxRequests) {
    return { ok: false, remaining: 0, retryAfterMs: b.resetAt - now };
  }
  b.count += 1;
  return { ok: true, remaining: maxRequests - b.count, retryAfterMs: 0 };
}

/** Whether `key` already has `maxRequests` in its current window, and how long until it ends. Counts nothing. */
export function rateLimitReached(key: string, maxRequests: number): { reached: boolean; retryAfterMs: number } {
  const b = buckets.get(key);
  const now = Date.now();
  if (!b || b.resetAt <= now || b.count < maxRequests) return { reached: false, retryAfterMs: 0 };
  return { reached: true, retryAfterMs: b.resetAt - now };
}

/** Counts one for `key`, whatever its count; the window starts with the first. */
export function countRateLimit(key: string, windowMs: number): void {
  checkRateLimit(key, Number.POSITIVE_INFINITY, windowMs);
}

const OK: Limit = { ok: true, retryAfterMs: 0 };
const limitOf = (r: { ok: boolean; retryAfterMs: number }): Limit => ({ ok: r.ok, retryAfterMs: r.retryAfterMs });

// Addresses. An IPv6 address counts by its /64: one connection usually has a whole /64 to pick
// addresses from, so counting each address alone would let it walk past any per-address limit.

/** The eight 16-bit groups of an IPv6 address (with an IPv4 tail, if any, folded in), or null. */
function hextets(input: string): number[] | null {
  let s = input;
  const v4 = /(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (v4) {
    const b = v4.slice(1).map(Number);
    if (b.some((x) => x > 255)) return null;
    s = s.slice(0, v4.index) + ((b[0] << 8) | b[1]).toString(16) + ":" + ((b[2] << 8) | b[3]).toString(16);
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const groups = (h: string) => (h === "" ? [] : h.split(":"));
  const head = groups(halves[0]);
  const tail = halves.length === 2 ? groups(halves[1]) : [];
  if (head.concat(tail).some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const zeros: string[] = halves.length === 2 ? new Array<string>(missing).fill("0") : [];
  return head.concat(zeros, tail).map((g) => parseInt(g, 16));
}

/**
 * An address as the per-address buckets count it: an IPv6 address by its /64 ("2001:db8:0:1::/64"),
 * an IPv4-mapped IPv6 address as its IPv4 address, anything else as given (trimmed, lowercased).
 */
export function addressBucket(address: string): string {
  let a = address.trim().toLowerCase();
  if (a.startsWith("[")) {
    const end = a.indexOf("]");
    if (end > 0) a = a.slice(1, end);
  }
  const zone = a.indexOf("%");
  if (zone >= 0 && a.includes(":")) a = a.slice(0, zone);
  if (!a.includes(":")) return a;
  const h = hextets(a);
  if (!h) return a;
  if (h.slice(0, 5).every((x) => x === 0) && h[5] === 0xffff) return `${h[6] >> 8}.${h[6] & 255}.${h[7] >> 8}.${h[7] & 255}`;
  return `${h.slice(0, 4).map((x) => x.toString(16)).join(":")}::/64`;
}

// The client address for a request, as the per-address buckets count it. athion.me is served by
// Caddy directly (no CDN in front since 2026-09-23); Caddy overwrites X-Forwarded-For with the
// address it actually received the connection from, so its first entry can be trusted. Headers a
// client can set itself, like cf-connecting-ip, cannot.
export function clientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return addressBucket(fwd.split(",")[0]!);
  return "unknown";
}

// Password checks (docs/PASSWORD_VAULT.md, "Rate limits"). Every check counts against its address:
// 10 every 15 minutes. Only a wrong key counts against the account, and only once the address let
// the request through, so nobody can hold off a member by sending well-formed nonsense, and a
// member's right password costs nothing. A check is refused while its failure bucket is full.
const PASSWORD_WINDOW_MS = 15 * 60 * 1000;
const PER_ADDRESS = 10;
/** Wrong keys an account takes every 15 minutes, from anyone signing in (no session). */
export const ACCOUNT_FAILURES = 25;
/** Wrong keys one Flux session of an account takes every 15 minutes (confirm, vault, vault-replace, password). */
export const SESSION_FAILURES = 10;

const refusedWhileFull = (key: string, max: number): Limit => {
  const full = rateLimitReached(key, max);
  return full.reached ? { ok: false, retryAfterMs: full.retryAfterMs } : OK;
};

const webFailures = (account: string) => `login:fail:web:${account}`;

/** A password check on athion.me, for `account` (its email, or the login if none). Counts against the address only. */
export function checkPasswordAttempt(request: Request, account: string): Limit {
  const address = checkRateLimit(`login:ip:${clientIp(request)}`, PER_ADDRESS, PASSWORD_WINDOW_MS);
  if (!address.ok) return limitOf(address);
  return refusedWhileFull(webFailures(account), ACCOUNT_FAILURES);
}

/** A wrong key (or old password) on athion.me: one failure for the account. */
export function recordPasswordFailure(account: string): void {
  countRateLimit(webFailures(account), PASSWORD_WINDOW_MS);
}

/**
 * Password checks an app's own server may make a minute, for all its members together: a ceiling
 * on what a leaked app secret (which can claim any member address) can try across accounts. Only
 * requests their address bucket let through count. 600, ten a second, is far beyond what signing
 * in and confirming key changes take.
 */
export const APP_PASSWORD_CHECKS_PER_MINUTE = 600;

/**
 * Every request from an app's server (Flux's /api/auth/flux routes) comes from that server's
 * address, so the app names the member's address as it saw it (`clientAddress`); that is used
 * only to count requests by. Without one, requests share one bucket.
 */
const appAddressKey = (app: string, clientAddress: string | null) => `${app}:${clientAddress === null ? "(none)" : addressBucket(clientAddress)}`;

const appFailures = (app: string, email: string, session: string | null) =>
  session === null ? `app-login:fail:${app}:${email}` : `app-login:fail:${app}:${email}:session:${session}`;

/**
 * A password check through an app's server: against the member address (10 every 15 minutes),
 * then the app's ceiling, then refused while the failure bucket is full: the account's for a
 * sign-in (no session), the (account, session) pair's for a signed-in session's check. Buckets of
 * the app's own: hammering athion.me's sign-in can't lock a member out of the app, nor the reverse.
 * Counts no failure: recordAppPasswordFailure does, for a wrong key.
 */
export function checkAppPasswordAttempt(app: string, email: string, clientAddress: string | null, session: string | null = null): Limit {
  const address = checkRateLimit(`app-login:ip:${appAddressKey(app, clientAddress)}`, PER_ADDRESS, PASSWORD_WINDOW_MS);
  if (!address.ok) return limitOf(address);
  const ceiling = checkRateLimit(`app-login:app:${app}`, APP_PASSWORD_CHECKS_PER_MINUTE, 60_000);
  if (!ceiling.ok) return limitOf(ceiling);
  return refusedWhileFull(appFailures(app, email, session), session === null ? ACCOUNT_FAILURES : SESSION_FAILURES);
}

/** A wrong key through an app's server: one failure for the account, or for the (account, session) pair. */
export function recordAppPasswordFailure(app: string, email: string, session: string | null = null): void {
  countRateLimit(appFailures(app, email, session), PASSWORD_WINDOW_MS);
}

/** Pre-logins an app's server may ask a minute: a lookup or an HMAC each, so sized for many addresses at once. */
export const APP_PRELOGINS_PER_MINUTE = 6000;

/**
 * Pre-logins (the salt before a password check): 30 per address every 10 minutes. Through an
 * app's server, per member address as the app names it, then APP_PRELOGINS_PER_MINUTE for the app
 * as a whole, counting only what the address let through.
 */
export function checkPreloginAttempt(request: Request, app?: { name: string; clientAddress: string | null }): Limit {
  if (!app) return limitOf(checkRateLimit(`prelogin:ip:${clientIp(request)}`, 30, 10 * 60 * 1000));
  const address = checkRateLimit(`prelogin:ip:${appAddressKey(app.name, app.clientAddress)}`, 30, 10 * 60 * 1000);
  if (!address.ok) return limitOf(address);
  return limitOf(checkRateLimit(`prelogin:app:${app.name}`, APP_PRELOGINS_PER_MINUTE, 60_000));
}

/**
 * Vault-status asks through an app's server (no password checked: whether a member's vault was
 * dropped). An app asks on every start, reconnect and every 10 minutes, so the counts are generous:
 * 120 per member address and 120 per account every 15 minutes, then 600 a minute for the app as a
 * whole, kept apart from the password checks' so a burst of reconnects can't hold up signing in.
 */
export function checkAppStatusAttempt(app: string, email: string, clientAddress: string | null): Limit {
  const address = checkRateLimit(`app-status:ip:${appAddressKey(app, clientAddress)}`, 120, PASSWORD_WINDOW_MS);
  if (!address.ok) return limitOf(address);
  const account = checkRateLimit(`app-status:account:${app}:${email}`, 120, PASSWORD_WINDOW_MS);
  if (!account.ok) return limitOf(account);
  return limitOf(checkRateLimit(`app-status:app:${app}`, 600, 60_000));
}

/** First passwords chosen through an app's server: 10 per member address every 10 minutes, then 120 a minute for the app. */
export function checkAppFirstPasswordAttempt(app: string, clientAddress: string | null): Limit {
  const address = checkRateLimit(`first-password:ip:${appAddressKey(app, clientAddress)}`, 10, 10 * 60 * 1000);
  if (!address.ok) return limitOf(address);
  return limitOf(checkRateLimit(`first-password:app:${app}`, 120, 60_000));
}

/** The Retry-After header for a refusal that lasts `retryAfterMs`. */
export const retryAfter = (retryAfterMs: number) => ({ "Retry-After": String(Math.max(1, Math.ceil(retryAfterMs / 1000))) });
