import { argon2id } from "hash-wasm";

// The Athion password derivation (docs/PASSWORD_VAULT.md, section 1). Every client derives the
// same way: athion.me's pages, the Flux app, the seed script and the tests. Nothing here talks to
// a server, and nothing here needs Node: it runs in the browser on WebCrypto and hash-wasm's
// WebAssembly (which is why the pages that use it need CSP 'wasm-unsafe-eval').
//
//   master    = Argon2id(NFKC(password), salt, m, t, p, 32 bytes), version 0x13
//   webKey    = HKDF-SHA256(master, salt = empty, info = "athion-auth-web-v1", 32)   athion.me's pages, to athion.me
//   fluxKey   = HKDF-SHA256(master, salt = empty, info = "athion-auth-flux-v1", 32)  the Flux app, through Flux's server
//   unlockKey = HKDF-SHA256(master, salt = empty, info = "athion-dm-unlock-v1", 32) never leaves the computer
//
// webKey and fluxKey are the only things derived from the password that a server ever receives,
// each by one audience only, so neither can sign in as the member with the other. Setting a
// password for the other audience takes its key's hash (keyHash: SHA-256 of the 32 bytes) instead
// of the key. unlockKey is an AES-256-GCM key that opens the DM vault, which only the Flux app uses.
// ("athion-auth-v1", a single key for both, is retired.)

/** Argon2id parameters: memory in KiB, iterations, lanes. */
export type Kdf = { alg: "argon2id"; m: number; t: number; p: number };

/** What a new password is derived with: 128 MiB, 3 passes, 1 lane. */
export const ISSUED_KDF: Readonly<Kdf> = Object.freeze({ alg: "argon2id", m: 131072, t: 3, p: 1 });

/**
 * Every client refuses parameters outside these. Below the floor, a server (or a database) handing
 * out weak parameters would make the authKey it receives cheap to guess the password from; above
 * the ceiling, the derivation itself is a denial of service.
 */
export const KDF_FLOOR = Object.freeze({ m: 65536, t: 3, p: 1 });
export const KDF_CEILING = Object.freeze({ m: 1048576, t: 10, p: 4 });

export const WEB_INFO = "athion-auth-web-v1";
export const FLUX_INFO = "athion-auth-flux-v1";
export const UNLOCK_INFO = "athion-dm-unlock-v1";
export const VAULT_AAD = "athion-dm-vault-v1";

/** Thrown when parameters are outside the floor and ceiling, or aren't Argon2id parameters at all. */
export class KdfRefused extends Error {
  constructor() {
    super("These sign-in settings aren't safe to use. Reload the page and try again.");
    this.name = "KdfRefused";
  }
}

// base64url without padding, without Buffer (this runs in the browser).

export function toB64u(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The bytes of a base64url string, or null unless it is the one canonical encoding of them. */
export function fromB64u(value: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]*$/.test(value) || value.length % 4 === 1) return null;
  const b64 = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  let raw: string;
  try {
    raw = atob(b64);
  } catch {
    return null;
  }
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  // A string whose unused low bits aren't zero decodes too; only the canonical one counts.
  return toB64u(out) === value ? out : null;
}

const bytesOf = (value: unknown, length: number): Uint8Array<ArrayBuffer> | null => {
  if (typeof value !== "string" || value.length !== Math.ceil((length * 4) / 3)) return null;
  const bytes = fromB64u(value);
  return bytes && bytes.length === length ? bytes : null;
};

/** A salt as it travels: 16 bytes, base64url without padding (22 characters). */
export const readSalt = (value: unknown) => bytesOf(value, 16);
export const isSalt = (value: unknown): value is string => readSalt(value) !== null;

/** A key (webKey or fluxKey, sent as `authKey`) as it travels: 32 bytes, base64url without padding (43 characters). */
export const readAuthKey = (value: unknown) => bytesOf(value, 32);
export const isAuthKey = (value: unknown): value is string => readAuthKey(value) !== null;

/** A key's hash (webKeyHash, fluxKeyHash) as it travels: SHA-256 of the key's 32 bytes, base64url (43 characters). */
export const readKeyHash = readAuthKey;
export const isKeyHash = isAuthKey;

/** The hash of a key, as sent to set a password for the other audience: base64url(SHA-256(the key's 32 bytes)). */
export async function keyHash(key: string): Promise<string> {
  const bytes = readAuthKey(key);
  if (!bytes) throw new Error("not a key");
  return toB64u(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
}

const isWhole = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n);

/**
 * Argon2id parameters from a request, the database or a server's answer (an object, or its JSON),
 * or null if they aren't Argon2id parameters within the floor and ceiling.
 */
export function parseKdf(value: unknown): Kdf | null {
  let v = value;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return null;
    }
  }
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const { alg, m, t, p } = v as Record<string, unknown>;
  if (alg !== "argon2id" || !isWhole(m) || !isWhole(t) || !isWhole(p)) return null;
  if (m < KDF_FLOOR.m || t < KDF_FLOOR.t || p < KDF_FLOOR.p) return null;
  if (m > KDF_CEILING.m || t > KDF_CEILING.t || p > KDF_CEILING.p) return null;
  return { alg, m, t, p };
}

/** Parameters as stored in users.kdf_params: exactly these four keys, in this order. */
export const kdfJson = (kdf: Kdf) => JSON.stringify({ alg: kdf.alg, m: kdf.m, t: kdf.t, p: kdf.p });

/** A fresh random salt for a new password. */
export function newSalt(): string {
  return toB64u(crypto.getRandomValues(new Uint8Array(16)));
}

const utf8 = (s: string) => new TextEncoder().encode(s);

/**
 * Argon2id over the password as given, with no checks on the parameters: the test vectors include
 * one below the floor. Everything else goes through deriveKeys, which refuses them.
 */
export async function argon2Master(
  password: string,
  salt: Uint8Array,
  kdf: { m: number; t: number; p: number },
): Promise<Uint8Array<ArrayBuffer>> {
  const master = await argon2id({
    password: utf8(password.normalize("NFKC")),
    salt,
    parallelism: kdf.p,
    iterations: kdf.t,
    memorySize: kdf.m,
    hashLength: 32,
    outputType: "binary",
  });
  return new Uint8Array(master);
}

/** HKDF-SHA256 with an empty salt: 32 bytes for `info`. */
export async function hkdf32(master: Uint8Array, info: string): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey("raw", new Uint8Array(master), "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(0), info: utf8(info) }, key, 256);
  return new Uint8Array(bits);
}

/** What a password derives to, as raw bytes: for the tests and the seed script. Refuses parameters outside the floor and ceiling. */
export async function deriveRaw(password: string, salt: string, kdf: unknown) {
  const params = parseKdf(kdf);
  const saltBytes = readSalt(salt);
  if (!params || !saltBytes) throw new KdfRefused();
  const master = await argon2Master(password, saltBytes, params);
  const webKey = await hkdf32(master, WEB_INFO);
  const fluxKey = await hkdf32(master, FLUX_INFO);
  const unlockKey = await hkdf32(master, UNLOCK_INFO);
  return { master, webKey, fluxKey, unlockKey };
}

export type DerivedKeys = {
  /** What athion.me's pages send to athion.me (as `authKey`), base64url. */
  webKey: string;
  /** What the Flux app sends, through Flux's server (as `authKey`), base64url. */
  fluxKey: string;
  /** Opens and seals the DM vault. Not extractable: the page can use it, never read it. */
  unlockKey: CryptoKey;
};

/** The keys a password derives with an account's salt and parameters; refuses parameters outside the floor and ceiling. */
export async function deriveKeys(password: string, salt: string, kdf: unknown): Promise<DerivedKeys> {
  const raw = await deriveRaw(password, salt, kdf);
  const unlockKey = await crypto.subtle.importKey("raw", raw.unlockKey, "AES-GCM", false, ["encrypt", "decrypt"]);
  const keys = { webKey: toB64u(raw.webKey), fluxKey: toB64u(raw.fluxKey), unlockKey };
  for (const bytes of [raw.master, raw.webKey, raw.fluxKey, raw.unlockKey]) bytes.fill(0);
  return keys;
}

// The DM vault: "v1." + b64u(iv, 12 bytes) + "." + b64u(AES-256-GCM(unlockKey, iv, V, aad)), V being 32 bytes.

const VAULT_RE = /^v1\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{64})$/;

/** Whether a value is a vault in the v1 form: a 12-byte iv and 48 bytes of sealed V (32) and tag (16). */
export function isDmVault(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const m = VAULT_RE.exec(value);
  return !!m && fromB64u(m[1])?.length === 12 && fromB64u(m[2])?.length === 48;
}

/** Seals V (32 bytes) with an unlockKey. */
export async function sealVault(v: Uint8Array, unlockKey: CryptoKey): Promise<string> {
  if (v.length !== 32) throw new Error("A vault holds 32 bytes");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: utf8(VAULT_AAD) }, unlockKey, new Uint8Array(v));
  return `v1.${toB64u(iv)}.${toB64u(new Uint8Array(sealed))}`;
}

/** Thrown when a vault doesn't open with the key: another password's, or not a vault at all. */
export class VaultWontOpen extends Error {
  constructor() {
    super("The Flux key store doesn't open with this password.");
    this.name = "VaultWontOpen";
  }
}

/** Opens a vault with an unlockKey: V, 32 bytes. */
export async function openVault(dmVault: string, unlockKey: CryptoKey): Promise<Uint8Array<ArrayBuffer>> {
  const m = isDmVault(dmVault) ? VAULT_RE.exec(dmVault) : null;
  if (!m) throw new VaultWontOpen();
  try {
    const v = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromB64u(m[1])!, additionalData: utf8(VAULT_AAD) },
      unlockKey,
      fromB64u(m[2])!,
    );
    return new Uint8Array(v);
  } catch {
    throw new VaultWontOpen();
  }
}
