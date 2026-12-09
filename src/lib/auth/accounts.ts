import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { verifyPassword } from "./password";
import { burnKeyCheck, digestOfKey, fakeSalt, normalizeLogin, verifierFromDigest, verifyKey } from "./auth-key";
import { ISSUED_KDF, isAuthKey, isSalt, kdfJson, parseKdf, readKeyHash, type Kdf } from "./kdf";

// Accounts as the password design sees them (docs/PASSWORD_VAULT.md). An account is in one of
// three states:
// - "keyed": salt, parameters and two verifiers, one per audience: athion.me's pages present the
//   webKey, the Flux app (through Flux's server) the fluxKey. Each audience's routes check only
//   its own verifier.
// - "legacy": a bcrypt password_hash from before. Its one-time upgrade on athion.me checks the old
//   password and sets a new one; until then nothing signs it in.
// - "none": no password at all (the owner added it and its member hasn't chosen one).

export type Audience = "web" | "flux";

export type Account = {
  id: string;
  email: string;
  username: string | null;
  displayName: string | null;
  role: string;
  passwordHash: string | null;
  kdfSalt: string | null;
  kdfParams: string | null;
  webAuthKeyHash: string | null;
  fluxAuthKeyHash: string | null;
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
  webAuthKeyHash: users.webAuthKeyHash,
  fluxAuthKeyHash: users.fluxAuthKeyHash,
  dmVault: users.dmVault,
  dmVaultEpoch: users.dmVaultEpoch,
};

/**
 * An account is keyed once it has a flux verifier. Its web verifier is empty after a password set
 * through Flux, which can't set athion.me's: the member's next sign-in on athion.me finishes it by
 * email (needsWebKey, issueWebKeyLink).
 */
export const stateOf = (a: Account): "keyed" | "legacy" | "none" =>
  a.fluxAuthKeyHash ? "keyed" : a.passwordHash ? "legacy" : "none";

/** A keyed account whose web verifier is empty: its password was last set through Flux. */
export const needsWebKey = (a: Account) => stateOf(a) === "keyed" && !a.webAuthKeyHash;

const verifierOf = (a: Account, audience: Audience) => (audience === "web" ? a.webAuthKeyHash : a.fluxAuthKeyHash);
const verifierColumn = (audience: Audience) => (audience === "web" ? users.webAuthKeyHash : users.fluxAuthKeyHash);

/** The longest login taken (an email can be 254 characters). */
const MAX_LOGIN = 320;

/** A login from a request, normalized (auth-key.ts, normalizeLogin), or null if it isn't one. */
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
 * The salt and parameters to derive with for `login` (normalized). A keyed account gets its own;
 * anyone else (an unknown login, an account from before, one without a password) gets
 * fakeSalt(login) with the issued parameters: the same shape, the same from one ask to the next,
 * and nothing written.
 */
export async function prelogin(login: string): Promise<{ salt: string; kdf: Kdf }> {
  const a = await findAccount(login);
  if (a && stateOf(a) === "keyed" && a.kdfSalt) {
    const kdf = parseKdf(a.kdfParams);
    if (kdf) return { salt: a.kdfSalt, kdf };
  }
  return { salt: fakeSalt(login), kdf: { ...ISSUED_KDF } };
}

export type KeyCheck = { ok: true; account: Account } | { ok: false; reason: "invalid" | "upgrade" };

/**
 * Checks a key against one audience's verifier (null account: none by that login). A legacy
 * account answers "upgrade" (only the upgrade on athion.me moves it over). No account, an account
 * without a password, and a wrong key all answer "invalid", after the same scrypt's worth of time.
 */
export async function checkKey(account: Account | null, key: string, audience: Audience): Promise<KeyCheck> {
  if (account && stateOf(account) === "legacy") return { ok: false, reason: "upgrade" };
  if (!account || stateOf(account) === "none") {
    await burnKeyCheck();
    return { ok: false, reason: "invalid" };
  }
  return (await verifyKey(key, verifierOf(account, audience))) ? { ok: true, account } : { ok: false, reason: "invalid" };
}

/**
 * A new password as one audience sends it, held as the SHA-256 digests the verifiers are made
 * from. athion.me's pages send their webKey (`authKey`) and the fluxKey's hash (`fluxKeyHash`), so
 * both verifiers are set. Flux sends only its fluxKey: what Flux's server relays can't choose
 * athion.me's key (it holds members' fluxKeys and the app secret), so the web verifier is left
 * EMPTY (webDigest null) and the member's next sign-in on athion.me finishes it by email.
 */
export type Credentials = { salt: string; kdf: Kdf; webDigest: Uint8Array | null; fluxDigest: Uint8Array };

/**
 * Credentials from a request body sent by `audience`, or why not. For "flux", a `webKeyHash` in
 * the body is never used (the Flux routes refuse a body that has one before getting here).
 */
export function readCredentials(body: unknown, audience: Audience): { ok: true; credentials: Credentials } | { ok: false; error: string } {
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  if (!isSalt(b.salt)) return { ok: false, error: "salt must be 16 bytes in base64url." };
  const kdf = parseKdf(b.kdf);
  if (!kdf || typeof b.kdf !== "object") return { ok: false, error: "kdf must be Argon2id parameters within Athion's floor and ceiling." };
  if (!isAuthKey(b.authKey)) return { ok: false, error: "authKey must be 32 bytes in base64url." };
  const own = digestOfKey(b.authKey);
  if (audience === "flux") return { ok: true, credentials: { salt: b.salt, kdf, webDigest: null, fluxDigest: own } };
  const fluxDigest = readKeyHash(b.fluxKeyHash);
  if (!fluxDigest) return { ok: false, error: "fluxKeyHash must be 32 bytes in base64url." };
  return { ok: true, credentials: { salt: b.salt, kdf, webDigest: own, fluxDigest } };
}

/**
 * The columns that set a password from credentials: salt, parameters, the flux verifier, and the
 * web verifier when the credentials came from athion.me (else it is cleared); any bcrypt hash goes.
 */
export async function credentialColumns(c: Credentials) {
  return {
    kdfSalt: c.salt,
    kdfParams: kdfJson(c.kdf),
    webAuthKeyHash: c.webDigest ? await verifierFromDigest(c.webDigest) : null,
    fluxAuthKeyHash: await verifierFromDigest(c.fluxDigest),
    passwordHash: null,
  };
}

/**
 * The column that ends every athion.me session of the account: its session generation, which each
 * session token carries, up by one (lib/auth/session.ts). Written with the new password.
 */
export const endSessionsColumns = () => ({ sessionGeneration: sql`${users.sessionGeneration} + 1` });

/**
 * The columns that drop the DM vault: cleared, and the epoch, which counts drops, up by one. On
 * every password change, reset, upgrade, and setup code claimed over a password: every Flux
 * computer then moves its keys to a vault under the new password (docs/PASSWORD_VAULT.md). Every
 * athion.me session of the account ends with it.
 */
export const vaultDropColumns = () => ({
  dmVault: null,
  dmVaultEpoch: sql`${users.dmVaultEpoch} + 1`,
  dmVaultUpdatedAt: new Date(),
  ...endSessionsColumns(),
});

/** Sets an account's password without the old one (a reset by email): new verifiers, the vault dropped. */
export async function replacePassword(userId: string, c: Credentials): Promise<void> {
  await db
    .update(users)
    .set({ ...(await credentialColumns(c)), ...vaultDropColumns(), updatedAt: new Date() })
    .where(eq(users.id, userId));
}

export type PasswordChange = { ok: true; epoch: number } | { ok: false; status: number; reason: string; error: string };

/**
 * Changes a keyed account's password, its old key having checked out against `audience`'s
 * verifier: both verifiers from the new keys, the vault dropped, the epoch up by one (the new
 * epoch is the answer). Only while that verifier is still the one checked, so of two changes at
 * once one wins and the other is refused rather than overwriting it.
 */
export async function changePassword(account: Account, c: Credentials, audience: Audience): Promise<PasswordChange> {
  const checked = verifierOf(account, audience);
  const [done] = await db
    .update(users)
    .set({ ...(await credentialColumns(c)), ...vaultDropColumns(), updatedAt: new Date() })
    .where(and(eq(users.id, account.id), checked ? eq(verifierColumn(audience), checked) : sql`false`))
    .returning({ epoch: users.dmVaultEpoch });
  if (!done) return { ok: false, status: 409, reason: "changed", error: "The password changed meanwhile. Start again." };
  return { ok: true, epoch: done.epoch };
}

export type Upgrade = { ok: true; account: Account } | { ok: false; reason: "invalid" };

/**
 * The one-time upgrade of an account from before, on athion.me: bcrypt checks the old password,
 * and the account takes the NEW password the page derived (salt, parameters, webKey, fluxKeyHash):
 * both verifiers from the new keys only, the vault dropped (there is none yet) and the epoch up by
 * one, the bcrypt hash gone. Athion sees the old password this once and never the new one.
 */
export async function upgradeLegacy(account: Account, oldPassword: string, c: Credentials): Promise<Upgrade> {
  if (stateOf(account) !== "legacy" || !account.passwordHash) return { ok: false, reason: "invalid" };
  if (!(await verifyPassword(oldPassword, account.passwordHash))) return { ok: false, reason: "invalid" };
  const [done] = await db
    .update(users)
    .set({ ...(await credentialColumns(c)), ...vaultDropColumns(), updatedAt: new Date() })
    .where(and(eq(users.id, account.id), eq(users.passwordHash, account.passwordHash), isNull(users.fluxAuthKeyHash)))
    .returning({ id: users.id });
  if (!done) return { ok: false, reason: "invalid" };
  return { ok: true, account: (await findAccountById(account.id))! };
}

export type VaultSet = { ok: true; epoch: number } | { ok: false; reason: "epoch" | "exists" | "changed" | "invalid"; epoch: number };

/** Why a conditional vault write found nothing to write: the flux verifier changed (invalid), or else `fallback`. */
async function vaultRefusal(account: Account, fallback: (now: Account) => VaultSet): Promise<VaultSet> {
  const now = await findAccountById(account.id);
  if (!now || now.fluxAuthKeyHash !== account.fluxAuthKeyHash) return { ok: false, reason: "invalid", epoch: now?.dmVaultEpoch ?? 0 };
  return fallback(now);
}

/**
 * Stores a DM vault for a keyed account that has none, if `epoch` is still the account's: Flux's
 * first computer to set up keys (or the first after a drop). Only ever sets one where there is
 * none. The fluxKey checked must still be the account's at the moment of writing.
 */
export async function setVault(account: Account, dmVault: string, epoch: number): Promise<VaultSet> {
  const [done] = await db
    .update(users)
    .set({ dmVault, dmVaultUpdatedAt: new Date() })
    .where(
      and(
        eq(users.id, account.id),
        eq(users.fluxAuthKeyHash, account.fluxAuthKeyHash!),
        eq(users.dmVaultEpoch, epoch),
        isNull(users.dmVault),
      ),
    )
    .returning({ epoch: users.dmVaultEpoch });
  if (done) return { ok: true, epoch: done.epoch };
  return vaultRefusal(account, (now) =>
    now.dmVaultEpoch !== epoch ? { ok: false, reason: "epoch", epoch: now.dmVaultEpoch } : { ok: false, reason: "exists", epoch: now.dmVaultEpoch },
  );
}

/**
 * Replaces the vault with one holding a new V (a key change: removing a computer, starting over),
 * as a compare-and-swap on the stored vault: only while it is still `current`. The epoch stays:
 * it counts drops, and a key change is no drop (docs/PASSWORD_VAULT.md, "The vault and its epoch").
 */
export async function replaceVault(account: Account, dmVault: string, current: string): Promise<VaultSet> {
  const [done] = await db
    .update(users)
    .set({ dmVault, dmVaultUpdatedAt: new Date() })
    .where(and(eq(users.id, account.id), eq(users.fluxAuthKeyHash, account.fluxAuthKeyHash!), eq(users.dmVault, current)))
    .returning({ epoch: users.dmVaultEpoch });
  if (done) return { ok: true, epoch: done.epoch };
  return vaultRefusal(account, (now) => ({ ok: false, reason: "changed", epoch: now.dmVaultEpoch }));
}

/** How an account is named to an app: as Athion sign-in always has. */
export const memberOf = (a: Account) => ({
  id: a.id,
  email: a.email,
  displayName: a.displayName || a.username || a.email.split("@")[0],
  username: a.username,
});

export const vaultOf = (a: Account) => ({ dmVault: a.dmVault, epoch: a.dmVaultEpoch });
