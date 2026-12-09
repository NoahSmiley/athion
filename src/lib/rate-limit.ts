// In-memory rate limiter. Resets when the process restarts. Good enough for
// low-traffic abuse prevention; replace with Redis if we ever scale.
//
// No imports: the review PoCs (src/lib/review8-, review9- and review10-ratelimit.test.ts) load this
// file with plain `node --test`.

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
/**
 * Wrong keys an account takes every 15 minutes from anyone signing in: on athion.me, a cap; through
 * an app, the shared bucket, which never refuses on its own (checkAppPasswordAttempt).
 */
export const ACCOUNT_FAILURES = 25;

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
 * The /48 an IPv6 address is in ("2001:db8:beef::/48"), or null for anything else (IPv4, an
 * IPv4-mapped address, or no address): one site usually holds a whole /48, 65,536 /64s, so a
 * Flux-wide ceiling also counts each /48, which gets at most a tenth of it.
 */
export function network48(address: string | null): string | null {
  if (address === null) return null;
  const bucket = addressBucket(address);
  if (!bucket.endsWith("::/64")) return null;
  return `${bucket.split(":").slice(0, 3).join(":")}::/48`;
}

/**
 * One request against a Flux-wide ceiling of `max` a minute, from `clientAddress`: first against
 * its /48's tenth (IPv6 only), then, if that let it through, against the ceiling itself, so a
 * refused request never counts toward what everyone else shares.
 */
function appCeiling(key: string, max: number, clientAddress: string | null): Limit {
  const net = network48(clientAddress);
  if (net !== null) {
    const share = checkRateLimit(`${key}:48:${net}`, Math.floor(max / 10), 60_000);
    if (!share.ok) return limitOf(share);
  }
  return limitOf(checkRateLimit(key, max, 60_000));
}

/**
 * Password checks an app's own server may make a minute, for all its members together: a ceiling
 * on what a leaked app secret (which can claim any member address) can try across accounts. Only
 * requests their address (and /48) let through count. 600, ten a second, is far beyond what
 * signing in and confirming key changes take.
 */
export const APP_PASSWORD_CHECKS_PER_MINUTE = 600;

/** Wrong keys one keyholder (a sealed computer, or a session that proved the password) takes every 15 minutes. */
export const KEYHOLDER_FAILURES = 10;
/**
 * The account's soft keyholder cap: wrong keys every 15 minutes across its keyholder checks. It
 * never refuses by itself; while it is full, a keyholder that already has a wrong key in the window
 * waits, and one with none still gets its check.
 */
export const KEYHOLDER_SOFT_CAP = 50;
/**
 * The account's hard keyholder cap: while it is full, every keyholder check waits except from a
 * keyholder Athion has seen pass. Bounds an app (a leaked secret) that invents sealed computers.
 */
export const KEYHOLDER_CAP = 100;
/** Wrong keys an account takes every 15 minutes across every other check (its shared 25 included): bounds a leaked app secret, which can name any address. */
export const OTHERS_CAP = 50;

// Keyholders Athion has seen pass: the device and the session of every check whose key was right
// (recordAppPasswordSuccess), per account, each kept 30 days from its latest pass. Such a keyholder
// is held only by its own 10, never by the account's keyholder caps. Only a right key adds to this,
// so nobody without the password can; and since one account's entries are bounded apart from every
// other's, someone with one password can't push another account's computers out.
export const SEEN_PASSING_MS = 30 * 24 * 60 * 60 * 1000;
/** Devices and sessions remembered per account; past it, the one that passed least recently goes. */
export const SEEN_PER_ACCOUNT = 64;
/** Accounts remembered; past it, the one with the least recent pass goes. */
export const SEEN_ACCOUNTS = 10_000;
const seenPassing = new Map<string, Map<string, number>>();

const seenIds = (session: string | null, sealed: boolean, device: string | null) => {
  const ids: string[] = [];
  if (sealed && device) ids.push(`device:${device}`);
  if (session !== null) ids.push(`session:${session}`);
  return ids;
};

function hasPassed(app: string, email: string, session: string | null, sealed: boolean, device: string | null): boolean {
  const account = seenPassing.get(`${app}:${email}`);
  if (!account) return false;
  const now = Date.now();
  let seen = false;
  for (const id of seenIds(session, sealed, device)) {
    const until = account.get(id);
    if (until === undefined) continue;
    if (until > now) seen = true;
    else account.delete(id);
  }
  return seen;
}

/**
 * A right key through an app's server, from a session: Athion has seen this session (and, when
 * sealed, its device) pass, for 30 days from now. From then on it is held only by its own 10.
 * A session that passes has proved the password, so it is a keyholder from here on whether or not
 * this check said so. A sign-in (no session) records nothing.
 */
export function recordAppPasswordSuccess(
  app: string,
  email: string,
  session: string | null = null,
  sealed = false,
  _proven = false,
  device: string | null = null,
): void {
  const ids = seenIds(session, sealed, device);
  if (ids.length === 0) return;
  const key = `${app}:${email}`;
  const account = seenPassing.get(key) ?? new Map<string, number>();
  // Delete and set again, so each map stays in order of the latest pass and the oldest goes first.
  seenPassing.delete(key);
  seenPassing.set(key, account);
  const until = Date.now() + SEEN_PASSING_MS;
  for (const id of ids) {
    account.delete(id);
    account.set(id, until);
  }
  while (account.size > SEEN_PER_ACCOUNT) account.delete(account.keys().next().value!);
  while (seenPassing.size > SEEN_ACCOUNTS) seenPassing.delete(seenPassing.keys().next().value!);
}

/**
 * Every request from an app's server (Flux's /api/auth/flux routes) comes from that server's
 * address, so the app names the member's address as it saw it (`clientAddress`); that is used
 * only to count requests by. Without one, requests share one bucket.
 */
const appAddressKey = (app: string, clientAddress: string | null) => `${app}:${clientAddress === null ? "(none)" : addressBucket(clientAddress)}`;

/**
 * Which failures a check through an app counts in (docs/PASSWORD_VAULT.md, "Rate limits"):
 * - a keyholder check (a session that is `sealed`, its computer sealed in the account's latest key
 *   backup, or `proven`, it proved the password): its own 10, keyed by `device` when sealed and
 *   given (many sessions minted on one computer are still one computer), else by session; and the
 *   account's keyholder count, which the soft cap of 50 and the hard cap of 100 read. Nobody
 *   without the password or one of the member's computers adds to these, so anonymous guessing
 *   never holds a keyholder off.
 * - every other check (sign-ins; sessions neither sealed nor proven): the account's shared 25,
 *   which never refuses on its own (see checkAppPasswordAttempt), and the others' cap of 50.
 */
function appFailureKind(app: string, email: string, session: string | null, sealed: boolean, proven: boolean, device: string | null) {
  if (session !== null && (sealed || proven)) {
    const own = sealed && device ? `device:${device}` : `session:${session}`;
    return { keyholder: true as const, own: `app-login:kh:${app}:${email}:${own}`, cap: `app-login:kh-all:${app}:${email}` };
  }
  return { keyholder: false as const, shared: `app-login:shared:${app}:${email}`, cap: `app-login:others-all:${app}:${email}` };
}

/** Wrong keys on one account from one /64 (an IPv4 address), and from its /48, on the others' path. */
const wrongFrom = (app: string, email: string, clientAddress: string | null) => {
  const net = network48(clientAddress);
  return {
    net64: `app-login:wrong64:${app}:${email}:${clientAddress === null ? "(none)" : addressBucket(clientAddress)}`,
    net48: net === null ? null : `app-login:wrong48:${app}:${email}:${net}`,
  };
};

/**
 * A password check through an app's server, before the key is looked at: against the member
 * address (10 every 15 minutes, every check), then the app's ceiling (and its /48 share), then:
 * - a keyholder check is refused while its own 10 is full. A keyholder Athion has seen pass
 *   (recordAppPasswordSuccess) is held by nothing else. Any other is refused while the account's
 *   hard keyholder cap (100) is full; and while its soft cap (50) is full, a keyholder that already
 *   has a wrong key in the window waits, and one with none still gets its check.
 * - any other check is refused while the others' cap (50) is full. The account's shared 25 never
 *   refuses on its own: while it is full, an address (/64) that already has a wrong key on this
 *   account in the window is refused, and so is a /48 with 2 or more; a fresh address still gets
 *   its check, so a correct key from it goes through.
 * Counts no failure: recordAppPasswordFailure does, for a wrong key.
 */
export function checkAppPasswordAttempt(
  app: string,
  email: string,
  clientAddress: string | null,
  session: string | null = null,
  sealed = false,
  proven = false,
  device: string | null = null,
): Limit {
  const address = checkRateLimit(`app-login:ip:${appAddressKey(app, clientAddress)}`, PER_ADDRESS, PASSWORD_WINDOW_MS);
  if (!address.ok) return limitOf(address);
  const ceiling = appCeiling(`app-login:app:${app}`, APP_PASSWORD_CHECKS_PER_MINUTE, clientAddress);
  if (!ceiling.ok) return ceiling;
  const kind = appFailureKind(app, email, session, sealed, proven, device);
  if (kind.keyholder) {
    const own = refusedWhileFull(kind.own, KEYHOLDER_FAILURES);
    if (!own.ok || hasPassed(app, email, session, sealed, device)) return own;
    const hard = refusedWhileFull(kind.cap, KEYHOLDER_CAP);
    if (!hard.ok) return hard;
    const soft = rateLimitReached(kind.cap, KEYHOLDER_SOFT_CAP);
    if (!soft.reached) return OK;
    // Under attack: a keyholder that already guessed wrong waits; one with none gets its check.
    const guessed = refusedWhileFull(kind.own, 1);
    return guessed.ok ? OK : { ok: false, retryAfterMs: Math.min(guessed.retryAfterMs, soft.retryAfterMs) };
  }
  const cap = refusedWhileFull(kind.cap, OTHERS_CAP);
  if (!cap.ok) return cap;
  const shared = rateLimitReached(kind.shared, ACCOUNT_FAILURES);
  if (!shared.reached) return OK;
  // Under attack: an address that already guessed wrong waits; a fresh one gets its check.
  const from = wrongFrom(app, email, clientAddress);
  const net64 = refusedWhileFull(from.net64, 1);
  if (!net64.ok) return net64;
  return from.net48 === null ? OK : refusedWhileFull(from.net48, 2);
}

/**
 * A wrong key through an app's server: one failure in each bucket the check counts in. On the
 * others' path, `clientAddress` (when given) also marks the address and its /48 as having guessed
 * wrong on this account, which is what holds it off while the shared bucket is full.
 */
export function recordAppPasswordFailure(
  app: string,
  email: string,
  session: string | null = null,
  sealed = false,
  proven = false,
  device: string | null = null,
  clientAddress?: string | null,
): void {
  const kind = appFailureKind(app, email, session, sealed, proven, device);
  if (kind.keyholder) {
    countRateLimit(kind.own, PASSWORD_WINDOW_MS);
    countRateLimit(kind.cap, PASSWORD_WINDOW_MS);
    return;
  }
  countRateLimit(kind.shared, PASSWORD_WINDOW_MS);
  countRateLimit(kind.cap, PASSWORD_WINDOW_MS);
  if (clientAddress !== undefined) {
    const from = wrongFrom(app, email, clientAddress);
    countRateLimit(from.net64, PASSWORD_WINDOW_MS);
    if (from.net48 !== null) countRateLimit(from.net48, PASSWORD_WINDOW_MS);
  }
}

/** Pre-logins an app's server may ask a minute: a lookup or an HMAC each, so sized for many addresses at once. */
export const APP_PRELOGINS_PER_MINUTE = 6000;

/**
 * Pre-logins (the salt before a password check): 30 per address every 10 minutes. Through an
 * app's server, per member address as the app names it, then APP_PRELOGINS_PER_MINUTE for the app
 * as a whole (and a tenth of it per /48), counting only what the address let through.
 */
export function checkPreloginAttempt(request: Request, app?: { name: string; clientAddress: string | null }): Limit {
  if (!app) return limitOf(checkRateLimit(`prelogin:ip:${clientIp(request)}`, 30, 10 * 60 * 1000));
  const address = checkRateLimit(`prelogin:ip:${appAddressKey(app.name, app.clientAddress)}`, 30, 10 * 60 * 1000);
  if (!address.ok) return limitOf(address);
  return appCeiling(`prelogin:app:${app.name}`, APP_PRELOGINS_PER_MINUTE, app.clientAddress);
}

/**
 * Vault-status asks through an app's server (no password checked: whether a member's vault was
 * dropped). An app asks on every start, reconnect and every 10 minutes, so the counts are generous:
 * 120 per member address and 120 per account every 15 minutes, then 600 a minute for the app as a
 * whole (a tenth of it per /48), kept apart from the password checks' so a burst of reconnects
 * can't hold up signing in.
 */
export function checkAppStatusAttempt(app: string, email: string, clientAddress: string | null): Limit {
  const address = checkRateLimit(`app-status:ip:${appAddressKey(app, clientAddress)}`, 120, PASSWORD_WINDOW_MS);
  if (!address.ok) return limitOf(address);
  const account = checkRateLimit(`app-status:account:${app}:${email}`, 120, PASSWORD_WINDOW_MS);
  if (!account.ok) return limitOf(account);
  return appCeiling(`app-status:app:${app}`, 600, clientAddress);
}

/** First passwords chosen through an app's server: 10 per member address every 10 minutes, then 120 a minute for the app (12 per /48). */
export function checkAppFirstPasswordAttempt(app: string, clientAddress: string | null): Limit {
  const address = checkRateLimit(`first-password:ip:${appAddressKey(app, clientAddress)}`, 10, 10 * 60 * 1000);
  if (!address.ok) return limitOf(address);
  return appCeiling(`first-password:app:${app}`, 120, clientAddress);
}

/**
 * A signed-in browser approving an app's sign-in code (ide/approve): 10 per account and 30 per
 * address every hour. Each approval mints an app session, so this bounds how many a stolen
 * browser session can make.
 */
export function checkApproveAttempt(request: Request, account: string): Limit {
  const address = checkRateLimit(`ide-approve:ip:${clientIp(request)}`, 30, 60 * 60 * 1000);
  if (!address.ok) return limitOf(address);
  return limitOf(checkRateLimit(`ide-approve:account:${account}`, 10, 60 * 60 * 1000));
}

/**
 * The emailed link that finishes signing in on athion.me after a password set in Flux: as resets
 * are, 10 per address and 3 per account every hour.
 */
export function checkWebKeyEmailAttempt(request: Request, account: string): Limit {
  const address = checkRateLimit(`web-key-email:ip:${clientIp(request)}`, 10, 60 * 60 * 1000);
  if (!address.ok) return limitOf(address);
  return limitOf(checkRateLimit(`web-key-email:account:${account}`, 3, 60 * 60 * 1000));
}

/** The Retry-After header for a refusal that lasts `retryAfterMs`. */
export const retryAfter = (retryAfterMs: number) => ({ "Retry-After": String(Math.max(1, Math.ceil(retryAfterMs / 1000))) });
