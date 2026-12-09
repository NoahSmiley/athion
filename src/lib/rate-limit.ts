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
 * Password checks an app's own server may make a minute, for all its members together: a ceiling
 * on what a leaked app secret (which can claim any member address) can try across accounts. 600,
 * ten a second, is far beyond what signing in and confirming key changes take.
 */
export const APP_PASSWORD_CHECKS_PER_MINUTE = 600;

/**
 * Every request from an app's server (Flux's /api/auth/flux routes) comes from that server's
 * address, so the app names the member's address as it saw it (`clientAddress`); that is used
 * only to count requests by. Without one, requests share one bucket.
 */
const appAddressKey = (app: string, clientAddress: string | null) => `${app}:${clientAddress ?? "(none)"}`;

const combine = (...limits: { ok: boolean; retryAfterMs: number }[]) => ({
  ok: limits.every((l) => l.ok),
  retryAfterMs: Math.max(...limits.map((l) => l.retryAfterMs)),
});

/**
 * A password check through an app's server: as athion.me's (10 per member address and 25 per
 * account every 15 minutes), but in buckets of the app's own, so hammering athion.me's sign-in for
 * an email can't lock its member out of the app, nor the reverse; and under the app's ceiling.
 */
export function checkAppPasswordAttempt(app: string, email: string, clientAddress: string | null): { ok: boolean; retryAfterMs: number } {
  return combine(
    checkRateLimit(`app-login:ip:${appAddressKey(app, clientAddress)}`, 10, PASSWORD_WINDOW_MS),
    checkRateLimit(`app-login:account:${app}:${email}`, 25, PASSWORD_WINDOW_MS),
    checkRateLimit(`app-login:app:${app}`, APP_PASSWORD_CHECKS_PER_MINUTE, 60_000),
  );
}

/**
 * Pre-logins (the salt before a password check): 30 per address every 10 minutes. Through an
 * app's server, per member address as the app names it, and 300 a minute for the app as a whole.
 */
export function checkPreloginAttempt(request: Request, app?: { name: string; clientAddress: string | null }): { ok: boolean; retryAfterMs: number } {
  if (!app) return combine(checkRateLimit(`prelogin:ip:${clientIp(request)}`, 30, 10 * 60 * 1000));
  return combine(
    checkRateLimit(`prelogin:ip:${appAddressKey(app.name, app.clientAddress)}`, 30, 10 * 60 * 1000),
    checkRateLimit(`prelogin:app:${app.name}`, 300, 60_000),
  );
}

/**
 * Vault-status asks through an app's server (no password checked: whether a member's vault was
 * reset). An app asks on every start, reconnect and every 10 minutes, so the counts are generous:
 * 120 per member address and 120 per account every 15 minutes, under a ceiling of 600 a minute for
 * the app as a whole, kept apart from the password checks' so a burst of reconnects can't hold up
 * signing in.
 */
export function checkAppStatusAttempt(app: string, email: string, clientAddress: string | null): { ok: boolean; retryAfterMs: number } {
  return combine(
    checkRateLimit(`app-status:ip:${appAddressKey(app, clientAddress)}`, 120, PASSWORD_WINDOW_MS),
    checkRateLimit(`app-status:account:${app}:${email}`, 120, PASSWORD_WINDOW_MS),
    checkRateLimit(`app-status:app:${app}`, 600, 60_000),
  );
}

/** First passwords chosen through an app's server: 10 per member address every 10 minutes, 120 a minute for the app. */
export function checkAppFirstPasswordAttempt(app: string, clientAddress: string | null): { ok: boolean; retryAfterMs: number } {
  return combine(
    checkRateLimit(`first-password:ip:${appAddressKey(app, clientAddress)}`, 10, 10 * 60 * 1000),
    checkRateLimit(`first-password:app:${app}`, 120, 60_000),
  );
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
