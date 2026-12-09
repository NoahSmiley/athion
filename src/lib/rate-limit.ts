// In-memory rate limiter. Resets when the process restarts. Good enough for
// low-traffic abuse prevention; replace with Redis if we ever scale.

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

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

// Password guesses, wherever Athion asks for one (signing in, confirming it's you
// for an app): at most 10 per address and 25 per account every 15 minutes, counted
// together so one can't be used to get around the other.
const PASSWORD_WINDOW_MS = 15 * 60 * 1000;

export function checkPasswordAttempt(request: Request, email: string): { ok: boolean; retryAfterMs: number } {
  const ip = checkRateLimit(`login:ip:${clientIp(request)}`, 10, PASSWORD_WINDOW_MS);
  const account = checkRateLimit(`login:account:${email}`, 25, PASSWORD_WINDOW_MS);
  return { ok: ip.ok && account.ok, retryAfterMs: Math.max(ip.retryAfterMs, account.retryAfterMs) };
}

/**
 * Password checks an app's own server may make a minute, for all its members together. Every one
 * of them comes from the app's one server, so its address can't be limited the way a browser's is;
 * the app limits its own users, and this bounds what any number of them (or a leaked app secret)
 * can try through it. 120, two a second, is far beyond what signing in and confirming key changes
 * take.
 */
export const APP_PASSWORD_CHECKS_PER_MINUTE = 120;

/**
 * A password check through an app's server (Flux's /api/auth/flux routes): against the account's
 * limit, shared with athion.me's sign-in (25 every 15 minutes, so one can't be used to get around
 * the other), and the app's own (APP_PASSWORD_CHECKS_PER_MINUTE) in place of an address's.
 */
export function checkAppPasswordAttempt(app: string, email: string): { ok: boolean; retryAfterMs: number } {
  const own = checkRateLimit(`login:app:${app}`, APP_PASSWORD_CHECKS_PER_MINUTE, 60_000);
  const account = checkRateLimit(`login:account:${email}`, 25, PASSWORD_WINDOW_MS);
  return { ok: own.ok && account.ok, retryAfterMs: Math.max(own.retryAfterMs, account.retryAfterMs) };
}

/** Pre-logins (the salt before a password check): 30 per address every 10 minutes, 300 a minute for an app's server. */
export function checkPreloginAttempt(request: Request, app?: string): { ok: boolean; retryAfterMs: number } {
  const { ok, retryAfterMs } = app
    ? checkRateLimit(`prelogin:app:${app}`, 300, 60_000)
    : checkRateLimit(`prelogin:ip:${clientIp(request)}`, 30, 10 * 60 * 1000);
  return { ok, retryAfterMs };
}

/** The Retry-After header for a refusal that lasts `retryAfterMs`. */
export const retryAfter = (retryAfterMs: number) => ({ "Retry-After": String(Math.max(1, Math.ceil(retryAfterMs / 1000))) });

// The client IP for a request. athion.me is served by Caddy directly (no CDN in
// front since 2026-09-23); Caddy overwrites X-Forwarded-For with the address it
// actually received the connection from, so its first entry can be trusted.
// Headers a client can set itself, like cf-connecting-ip, cannot.
export function clientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  return "unknown";
}
