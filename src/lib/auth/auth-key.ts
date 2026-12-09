import { createHash, createHmac, hkdfSync, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { readAuthKey, readSalt, toB64u } from "./kdf";

// What Athion keeps of the keys a password derives, and the salts it answers a pre-login with
// (docs/PASSWORD_VAULT.md, "Keys"). Server only.
//
// Each account has two verifiers, one per audience: users.web_auth_key_hash for athion.me's webKey
// and users.flux_auth_key_hash for Flux's fluxKey. A verifier is scrypt (N = 2^15, r = 8, p = 1,
// 32 bytes, 16-byte random salt) over SHA-256 of the key's 32 bytes, stored as
// scrypt$32768$8$1$<salt b64url>$<hash b64url>. Hashing the key first is what lets one audience set
// the other's verifier from a key hash (webKeyHash, fluxKeyHash) without ever holding that key.

const N = 32768;
const R = 8;
const P = 1;
const KEYLEN = 32;
// scrypt needs 128 * N * r bytes (32 MiB here); Node's default ceiling is exactly that, so give room.
const MAXMEM = 64 * 1024 * 1024;

const STORED_RE = /^scrypt\$(\d+)\$(\d+)\$(\d+)\$([A-Za-z0-9_-]{22})\$([A-Za-z0-9_-]{43})$/;

function scryptAsync(input: Uint8Array, salt: Uint8Array, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(input, salt, KEYLEN, { N: n, r, p, maxmem: MAXMEM }, (err, out) => (err ? reject(err) : resolve(out))),
  );
}

/** SHA-256 of a key's 32 bytes: what a key hash (webKeyHash, fluxKeyHash) carries. */
export function digestOfKey(key: string): Uint8Array {
  const bytes = readAuthKey(key);
  if (!bytes) throw new Error("not a key");
  return new Uint8Array(createHash("sha256").update(bytes).digest());
}

/** The verifier to store for a key's digest: scrypt$32768$8$1$<salt>$<hash>. */
export async function verifierFromDigest(digest: Uint8Array): Promise<string> {
  if (digest.length !== 32) throw new Error("not a key digest");
  const salt = randomBytes(16);
  const hash = await scryptAsync(digest, salt, N, R, P);
  return `scrypt$${N}$${R}$${P}$${toB64u(salt)}$${toB64u(hash)}`;
}

/** The verifier to store for a key itself. */
export const verifierFromKey = async (key: string) => verifierFromDigest(digestOfKey(key));

/** The stored parameters, if they are ones this code would make (a value outside them is no verifier). */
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
 * Whether `key` is the one `stored` was made from. The comparison is in constant time, and a
 * missing or malformed verifier costs the same scrypt as a real one, so the time taken says nothing.
 */
export async function verifyKey(key: string, stored: string | null | undefined): Promise<boolean> {
  const bytes = readAuthKey(key);
  const parsed = stored ? parseStored(stored) : null;
  if (!bytes || !parsed) {
    await burnKeyCheck();
    return false;
  }
  const hash = await scryptAsync(createHash("sha256").update(bytes).digest(), parsed.salt, parsed.n, parsed.r, parsed.p);
  return timingSafeEqual(hash, parsed.hash);
}

const BURN_INPUT = new Uint8Array(32);
const BURN_SALT = new Uint8Array(16);

/** One scrypt's worth of work, for an answer that has no verifier to check (an unknown account). */
export async function burnKeyCheck(): Promise<void> {
  await scryptAsync(BURN_INPUT, BURN_SALT, N, R, P);
}

// Pre-login: before a client can derive, it needs the account's salt and parameters. A login that
// names no keyed account gets a salt all the same, made from the login with a server secret, so the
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

/**
 * A login as accounts are looked up by, and as Flux's server keys its own limits by: what
 * JavaScript's String.prototype.trim strips (Unicode White_Space except U+0085, plus U+FEFF) taken
 * off both ends, then lowercased. Nothing else (no NFKC). Rust must match: str::trim keeps U+FEFF.
 */
export const normalizeLogin = (login: string) => login.trim().toLowerCase();

/** The salt an unknown login gets: HMAC-SHA256(secret, "athion-prelogin-v1:" + login)[0..16], base64url. */
export function fakeSalt(login: string): string {
  const mac = createHmac("sha256", preloginSecret()).update(`athion-prelogin-v1:${normalizeLogin(login)}`).digest();
  return toB64u(new Uint8Array(mac.subarray(0, 16)));
}
