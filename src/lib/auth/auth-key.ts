import { createHmac, hkdfSync, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { readAuthKey, readSalt, toB64u } from "./kdf";

// What Athion keeps of an authKey, and the salts it answers a pre-login with (docs/PASSWORD_VAULT.md,
// section 2). Server only.
//
// users.auth_key_hash is scrypt (N = 2^15, r = 8, p = 1, 32 bytes, 16-byte random salt) over the
// authKey's 32 bytes, stored as scrypt$32768$8$1$<salt b64url>$<hash b64url>. The authKey is itself
// the output of Argon2id at 128 MiB, so this second, slower-than-a-hash step is what stands between
// a copy of the database and signing in with what it holds.

const N = 32768;
const R = 8;
const P = 1;
const KEYLEN = 32;
// scrypt needs 128 * N * r bytes (32 MiB here); Node's default ceiling is exactly that, so give room.
const MAXMEM = 64 * 1024 * 1024;

const STORED_RE = /^scrypt\$(\d+)\$(\d+)\$(\d+)\$([A-Za-z0-9_-]{22})\$([A-Za-z0-9_-]{43})$/;

function scryptAsync(key: Uint8Array, salt: Uint8Array, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(key, salt, KEYLEN, { N: n, r, p, maxmem: MAXMEM }, (err, out) => (err ? reject(err) : resolve(out))),
  );
}

/** What to store for an authKey: scrypt$32768$8$1$<salt>$<hash>. Throws if it isn't an authKey. */
export async function hashAuthKey(authKey: string): Promise<string> {
  const key = readAuthKey(authKey);
  if (!key) throw new Error("not an authKey");
  const salt = randomBytes(16);
  const hash = await scryptAsync(key, salt, N, R, P);
  return `scrypt$${N}$${R}$${P}$${toB64u(salt)}$${toB64u(hash)}`;
}

/** The stored parameters, if they are ones this code would make (a value outside them is no hash). */
function parseStored(stored: string) {
  const m = STORED_RE.exec(stored);
  if (!m) return null;
  const [n, r, p] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (n !== N || r !== R || p !== P) return null;
  const salt = readSalt(m[4]);
  const hash = readAuthKey(m[5]);
  return salt && hash ? { n, r, p, salt, hash } : null;
}

/**
 * Whether `authKey` is the one `stored` was made from. The comparison is in constant time, and a
 * missing or malformed hash costs the same scrypt as a real one, so the time taken says nothing.
 */
export async function verifyAuthKey(authKey: string, stored: string | null | undefined): Promise<boolean> {
  const key = readAuthKey(authKey);
  const parsed = stored ? parseStored(stored) : null;
  if (!key || !parsed) {
    await burnAuthKeyCheck();
    return false;
  }
  const hash = await scryptAsync(key, parsed.salt, parsed.n, parsed.r, parsed.p);
  return timingSafeEqual(hash, parsed.hash);
}

const BURN_KEY = new Uint8Array(32);
const BURN_SALT = new Uint8Array(16);

/** One scrypt's worth of work, for an answer that has no hash to check (an unknown account). */
export async function burnAuthKeyCheck(): Promise<void> {
  await scryptAsync(BURN_KEY, BURN_SALT, N, R, P);
}

// Pre-login: before a client can derive, it needs the account's salt and parameters. An account
// that doesn't exist gets a salt all the same, made from the login with a server secret, so the
// answer is the same shape and stays the same from one ask to the next.

/**
 * The key the made-up salts are made with: PRELOGIN_SECRET if it is set (32 or more characters), or
 * else one derived from JWT_SECRET with HKDF-SHA256 (info "athion-prelogin-secret-v1"), so it stays
 * the same across restarts without another secret to keep. Changing it changes every made-up salt.
 */
export function preloginSecret(): Uint8Array {
  const own = process.env.PRELOGIN_SECRET ?? "";
  if (own.length >= 32) return new TextEncoder().encode(own);
  if (own) throw new Error("PRELOGIN_SECRET is shorter than 32 characters");
  const jwt = process.env.JWT_SECRET;
  if (!jwt) throw new Error("Neither PRELOGIN_SECRET nor JWT_SECRET is set");
  return new Uint8Array(hkdfSync("sha256", jwt, new Uint8Array(0), "athion-prelogin-secret-v1", 32));
}

/** A login as accounts are looked up by: trimmed and lowercased. */
export const normalizeLogin = (login: string) => login.trim().toLowerCase();

/** The salt an unknown login gets: HMAC-SHA256(secret, "athion-prelogin-v1:" + login)[0..16], base64url. */
export function fakeSalt(login: string): string {
  const mac = createHmac("sha256", preloginSecret()).update(`athion-prelogin-v1:${normalizeLogin(login)}`).digest();
  return toB64u(new Uint8Array(mac.subarray(0, 16)));
}
