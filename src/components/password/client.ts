// What athion.me's pages do with a password, in the browser (docs/PASSWORD_VAULT.md). The password
// never leaves the page: it is turned into an authKey (Argon2id, then HKDF), and only that is
// sent. The derivation module (with hash-wasm's WebAssembly) and the list of common passwords load
// only when a page first needs them.

import type { Kdf } from "@/lib/auth/kdf";
import { COMMON_PASSWORDS_PATH, checkPasswordRules, parseCommonPasswords, type PasswordOwner, type RuleResult } from "@/lib/auth/password-rules";

const kdfModule = () => import("@/lib/auth/kdf");

/** A failure to show as it is: the message is for the person. */
export class PasswordError extends Error {
  constructor(
    message: string,
    readonly status = 0,
    readonly body: Record<string, unknown> | null = null,
  ) {
    super(message);
    this.name = "PasswordError";
  }
}

const SOMETHING_WRONG = "Something went wrong. Try again.";

/** POSTs JSON and reads the reply's JSON (null if it has none). */
export async function postJson(path: string, body: unknown): Promise<{ status: number; ok: boolean; body: Record<string, unknown> | null }> {
  let res: Response;
  try {
    res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new PasswordError(SOMETHING_WRONG);
  }
  const data = await res.json().catch(() => null);
  return { status: res.status, ok: res.ok, body: data && typeof data === "object" ? data : null };
}

/** The salt and parameters an account's password derives with (an unknown login gets some too). */
export async function prelogin(login: string): Promise<{ salt: string; kdf: Kdf }> {
  const r = await postJson("/api/auth/prelogin", { login });
  if (!r.ok || !r.body) throw new PasswordError(String(r.body?.error ?? SOMETHING_WRONG), r.status, r.body);
  return r.body as { salt: string; kdf: Kdf };
}

async function derive(password: string, salt: string, kdf: unknown) {
  const { deriveKeys, KdfRefused } = await kdfModule();
  try {
    return await deriveKeys(password, salt, kdf);
  } catch (e) {
    if (e instanceof KdfRefused) throw new PasswordError(e.message);
    // Argon2id at 128 MiB: a browser short of memory can't.
    throw new PasswordError("This browser couldn't prepare your password. Close some tabs and try again.");
  }
}

/** The keys a password derives for an account (its salt from the pre-login). */
export async function keysFor(login: string, password: string) {
  const { salt, kdf } = await prelogin(login);
  return derive(password, salt, kdf);
}

/** A new password's salt (fresh), parameters (the issued ones), authKey and unlockKey. */
export async function newPasswordKeys(password: string) {
  const { ISSUED_KDF, newSalt } = await kdfModule();
  const salt = newSalt();
  const kdf: Kdf = { ...ISSUED_KDF };
  const keys = await derive(password, salt, kdf);
  return { credentials: { salt, kdf, authKey: keys.authKey }, unlockKey: keys.unlockKey };
}

let common: Promise<Set<string>> | null = null;

/** The list of common passwords, fetched once (public/passwords/). */
function commonPasswords(): Promise<Set<string>> {
  common ??= fetch(COMMON_PASSWORDS_PATH)
    .then((res) => {
      if (!res.ok) throw new Error(String(res.status));
      return res.text();
    })
    .then(parseCommonPasswords)
    .catch((e) => {
      common = null;
      throw e;
    });
  return common;
}

/** Starts fetching the list, for a page about to ask for a new password. */
export function preloadPasswordRules(): void {
  void commonPasswords().catch(() => {});
}

/** Checks a new password against the rules; the result's message is for the person. */
export async function checkNewPassword(password: string, owner: PasswordOwner): Promise<RuleResult> {
  let list: Set<string>;
  try {
    list = await commonPasswords();
  } catch {
    throw new PasswordError("Couldn't check the password just now. Try again.");
  }
  return checkPasswordRules(password, list, owner);
}

/**
 * Signs in on athion.me: derives the authKey and sends it. An account from before Athion stopped
 * receiving passwords answers 409 once; the password is then sent this one time, and the account
 * moves over. The reply's body on success, or a PasswordError with the message to show.
 */
export async function signIn(login: string, password: string): Promise<Record<string, unknown>> {
  const { authKey } = await keysFor(login, password);
  let r = await postJson("/api/auth/login", { login, authKey });
  if (r.status === 409 && r.body?.upgrade) r = await postJson("/api/auth/login", { login, authKey, password });
  if (!r.ok) throw new PasswordError(String(r.body?.error ?? "Couldn't sign in."), r.status, r.body);
  return r.body ?? {};
}

/** Seals the vault anew: opened with the old password's key, sealed with the new one's. Null if there is none. */
export async function rewrapVault(dmVault: string | null, oldKey: CryptoKey, newKey: CryptoKey): Promise<string | null> {
  if (!dmVault) return null;
  const { openVault, sealVault, VaultWontOpen } = await kdfModule();
  let v: Uint8Array;
  try {
    v = await openVault(dmVault, oldKey);
  } catch (e) {
    if (e instanceof VaultWontOpen) throw new PasswordError("That isn't your current password.");
    throw e;
  }
  try {
    return await sealVault(v, newKey);
  } finally {
    v.fill(0);
  }
}
