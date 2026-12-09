import { randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { verifyPassword } from "./password";
import { burnAuthKeyCheck, fakeSalt, hashAuthKey, normalizeLogin, verifyAuthKey } from "./auth-key";
import { ISSUED_KDF, deriveRaw, isAuthKey, isSalt, kdfJson, parseKdf, readAuthKey, toB64u, type Kdf } from "./kdf";

// Accounts as the password design sees them (docs/PASSWORD_VAULT.md). An account is in one of
// three states:
// - "keyed": it has kdf_salt, kdf_params and auth_key_hash; signing in takes the authKey.
// - "legacy": it still has a bcrypt password_hash from before. Its next sign-in on athion.me sends
//   the password once more, which upgrades it; until then nothing else can sign it in.
// - "none": no password at all (the owner added it and its member hasn't chosen one).

export type Account = {
  id: string;
  email: string;
  username: string | null;
  displayName: string | null;
  role: string;
  passwordHash: string | null;
  kdfSalt: string | null;
  kdfParams: string | null;
  authKeyHash: string | null;
  dmVault: string | null;
  dmVaultEpoch: number;
};

const columns = {
  id: users.id,
  email: users.email,
  username: users.username,
  displayName: users.displayName,
  role: users.role,
  passwordHash: users.passwordHash,
  kdfSalt: users.kdfSalt,
  kdfParams: users.kdfParams,
  authKeyHash: users.authKeyHash,
  dmVault: users.dmVault,
  dmVaultEpoch: users.dmVaultEpoch,
};

export const stateOf = (a: Account): "keyed" | "legacy" | "none" =>
  a.authKeyHash ? "keyed" : a.passwordHash ? "legacy" : "none";

/** The longest login taken (an email can be 254 characters). */
const MAX_LOGIN = 320;

/** A login from a request: trimmed and lowercased, or null if it isn't one. */
export function readLogin(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const login = normalizeLogin(value);
  return login && login.length <= MAX_LOGIN ? login : null;
}

/** The account a login names: an email if it has an @, else a username (usernames can't have one). */
export async function findAccount(login: string): Promise<Account | null> {
  const where = login.includes("@") ? eq(users.email, login) : eq(users.username, login);
  const [a] = await db.select(columns).from(users).where(where).limit(1);
  return a ?? null;
}

export async function findAccountById(id: string): Promise<Account | null> {
  const [a] = await db.select(columns).from(users).where(eq(users.id, id)).limit(1);
  return a ?? null;
}

/**
 * The salt and parameters to derive with for `login` (normalized). A keyed account gets its own.
 * A legacy account gets a random salt, stored the first time it is asked for, which its upgrade
 * then keeps. Anyone else, an unknown login included, gets fakeSalt(login) with the issued
 * parameters: the same shape, the same from one ask to the next.
 */
export async function prelogin(login: string): Promise<{ salt: string; kdf: Kdf }> {
  const a = await findAccount(login);
  if (a && a.kdfSalt && a.kdfParams && stateOf(a) !== "none") {
    const kdf = parseKdf(a.kdfParams);
    if (kdf) return { salt: a.kdfSalt, kdf };
  }
  if (a && stateOf(a) === "legacy") {
    const salt = toB64u(randomBytes(16));
    await db
      .update(users)
      .set({ kdfSalt: salt, kdfParams: kdfJson(ISSUED_KDF) })
      .where(and(eq(users.id, a.id), isNull(users.kdfSalt), isNull(users.authKeyHash)));
    // Two asks at once: whichever stored first is the salt.
    const [now] = await db.select({ kdfSalt: users.kdfSalt, kdfParams: users.kdfParams }).from(users).where(eq(users.id, a.id));
    const kdf = parseKdf(now?.kdfParams);
    if (now?.kdfSalt && kdf) return { salt: now.kdfSalt, kdf };
  }
  return { salt: fakeSalt(login), kdf: { ...ISSUED_KDF } };
}

export type KeyCheck = { ok: true; account: Account } | { ok: false; reason: "invalid" | "upgrade" };

/**
 * Checks an authKey for an account (null: none by that login). A legacy account answers "upgrade"
 * (only a sign-in on athion.me, with the password once, can move it over). No account, an account
 * without a password, and a wrong key all answer "invalid", after the same scrypt's worth of time.
 */
export async function checkAuthKey(account: Account | null, authKey: string): Promise<KeyCheck> {
  if (account && stateOf(account) === "legacy") return { ok: false, reason: "upgrade" };
  if (!account || stateOf(account) === "none") {
    await burnAuthKeyCheck();
    return { ok: false, reason: "invalid" };
  }
  return (await verifyAuthKey(authKey, account.authKeyHash)) ? { ok: true, account } : { ok: false, reason: "invalid" };
}

export type Upgrade = { ok: true; account: Account } | { ok: false; reason: "invalid" | "mismatch" };

/**
 * A legacy account's sign-in, with the password sent once alongside the authKey: bcrypt checks the
 * password, Athion derives the authKey from it itself with the salt the pre-login stored, and only
 * if that is the authKey sent does it keep its hash and drop the bcrypt one. A client that sent an
 * authKey of something else ("mismatch") can't leave the account with a key its password doesn't
 * derive. After this, Athion never sees the password again.
 */
export async function upgradeLegacy(account: Account, authKey: string, password: string): Promise<Upgrade> {
  if (stateOf(account) !== "legacy" || !account.passwordHash) return { ok: false, reason: "invalid" };
  if (!(await verifyPassword(password, account.passwordHash))) return { ok: false, reason: "invalid" };
  if (!account.kdfSalt || !parseKdf(account.kdfParams)) return { ok: false, reason: "mismatch" };
  const derived = await deriveRaw(password, account.kdfSalt, account.kdfParams);
  const sent = readAuthKey(authKey);
  const same = !!sent && timingSafeEqual(derived.authKey, sent);
  derived.master.fill(0);
  derived.unlockKey.fill(0);
  if (!same) return { ok: false, reason: "mismatch" };

  const authKeyHash = await hashAuthKey(authKey);
  const [done] = await db
    .update(users)
    .set({ authKeyHash, passwordHash: null, updatedAt: new Date() })
    .where(
      and(
        eq(users.id, account.id),
        eq(users.passwordHash, account.passwordHash),
        eq(users.kdfSalt, account.kdfSalt),
        isNull(users.authKeyHash),
      ),
    )
    .returning({ id: users.id });
  if (!done) {
    // Upgraded at the same moment by another sign-in, with the same password and salt: check as keyed.
    const fresh = await findAccountById(account.id);
    if (fresh && stateOf(fresh) === "keyed" && (await verifyAuthKey(authKey, fresh.authKeyHash))) return { ok: true, account: fresh };
    return { ok: false, reason: "invalid" };
  }
  return { ok: true, account: (await findAccountById(account.id))! };
}

/** A new password's salt, parameters and authKey, as a page or app sends them. */
export type Credentials = { salt: string; kdf: Kdf; authKey: string };

/** Credentials from a request body, or why not: each must be well formed, and the parameters within the floor and ceiling. */
export function readCredentials(body: unknown): { ok: true; credentials: Credentials } | { ok: false; error: string } {
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  if (!isSalt(b.salt)) return { ok: false, error: "salt must be 16 bytes in base64url." };
  const kdf = parseKdf(b.kdf);
  if (!kdf || typeof b.kdf !== "object") return { ok: false, error: "kdf must be Argon2id parameters within Athion's floor and ceiling." };
  if (!isAuthKey(b.authKey)) return { ok: false, error: "authKey must be 32 bytes in base64url." };
  return { ok: true, credentials: { salt: b.salt, kdf, authKey: b.authKey } };
}

/** The columns that set a password from credentials; the bcrypt hash, if any, goes. */
export async function credentialColumns(c: Credentials) {
  return { kdfSalt: c.salt, kdfParams: kdfJson(c.kdf), authKeyHash: await hashAuthKey(c.authKey), passwordHash: null };
}

/**
 * The columns that also clear the DM vault and move its epoch on: for a password replaced without
 * the old one (a reset by email, a new setup code at the door). The vault was sealed with a key
 * only the old password derives, so it couldn't be opened anyway; the epoch tells a Flux computer
 * that a vault it made before this is not the account's.
 */
export const vaultResetColumns = () => ({
  dmVault: null,
  dmVaultEpoch: sql`${users.dmVaultEpoch} + 1`,
  dmVaultUpdatedAt: new Date(),
});

/** Sets an account's password from credentials, replacing any it had without the old one: the vault goes, the epoch moves. */
export async function replacePassword(userId: string, c: Credentials): Promise<void> {
  await db
    .update(users)
    .set({ ...(await credentialColumns(c)), ...vaultResetColumns(), updatedAt: new Date() })
    .where(eq(users.id, userId));
}

export type PasswordChange = { ok: true } | { ok: false; status: number; reason: string; error: string };

/**
 * Changes a keyed account's password, given that its old authKey checked out against `checkedHash`.
 * The vault, if the account has one, must come rewrapped (`dmVault`, sealed with the new password's
 * unlockKey): it is required then, and refused when there is none. The update only happens while
 * the hash and vault are still the ones checked, so a change racing another, or a vault set
 * meanwhile, is refused rather than leaving a vault the new password can't open.
 */
export async function changePassword(account: Account, c: Credentials, dmVault: string | null): Promise<PasswordChange> {
  if (account.dmVault && !dmVault) {
    return { ok: false, status: 400, reason: "vault_required", error: "The account has a DM vault: send it sealed with the new password." };
  }
  if (!account.dmVault && dmVault) {
    return { ok: false, status: 400, reason: "no_vault", error: "The account has no DM vault to replace." };
  }
  const [done] = await db
    .update(users)
    .set({
      ...(await credentialColumns(c)),
      ...(dmVault ? { dmVault, dmVaultUpdatedAt: new Date() } : {}),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(users.id, account.id),
        eq(users.authKeyHash, account.authKeyHash!),
        account.dmVault ? eq(users.dmVault, account.dmVault) : isNull(users.dmVault),
      ),
    )
    .returning({ id: users.id });
  if (!done) {
    return { ok: false, status: 409, reason: "changed", error: "The account changed meanwhile. Start again." };
  }
  return { ok: true };
}

export type VaultSet = { ok: true; epoch: number } | { ok: false; reason: "epoch" | "exists" | "invalid"; epoch: number };

/**
 * Stores a DM vault for a keyed account that has none, if `epoch` is still the account's: Flux's
 * first computer to set up keys (or the first after a reset). Only ever sets one where there is
 * none; only a password change replaces one. The authKey that was checked must still be the
 * account's at the moment of writing.
 */
export async function setVault(account: Account, dmVault: string, epoch: number): Promise<VaultSet> {
  const [done] = await db
    .update(users)
    .set({ dmVault, dmVaultUpdatedAt: new Date() })
    .where(
      and(
        eq(users.id, account.id),
        eq(users.authKeyHash, account.authKeyHash!),
        eq(users.dmVaultEpoch, epoch),
        isNull(users.dmVault),
      ),
    )
    .returning({ epoch: users.dmVaultEpoch });
  if (done) return { ok: true, epoch: done.epoch };
  const now = await findAccountById(account.id);
  if (!now || now.authKeyHash !== account.authKeyHash) return { ok: false, reason: "invalid", epoch: now?.dmVaultEpoch ?? 0 };
  if (now.dmVaultEpoch !== epoch) return { ok: false, reason: "epoch", epoch: now.dmVaultEpoch };
  return { ok: false, reason: "exists", epoch: now.dmVaultEpoch };
}

/** How an account is named to an app: as Athion sign-in always has. */
export const memberOf = (a: Account) => ({
  id: a.id,
  email: a.email,
  displayName: a.displayName || a.username || a.email.split("@")[0],
  username: a.username,
});

export const vaultOf = (a: Account) => ({ dmVault: a.dmVault, epoch: a.dmVaultEpoch });
