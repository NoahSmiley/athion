import { sql } from "drizzle-orm";
import { bigserial, boolean, check, integer, jsonb, pgTable, uuid, text, timestamp, type AnyPgColumn } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  username: text("username").unique(),
  /**
   * bcrypt of the password, only for an account that hasn't signed in on athion.me since Athion
   * stopped receiving passwords (migration 0022). Its one-time upgrade, which chooses a new
   * password, replaces it with the two verifiers below. Null as well for an account the owner
   * added, until its member chooses a password.
   */
  passwordHash: text("password_hash"),
  /** The account's Argon2id salt, 16 bytes base64url (lib/auth/kdf.ts). */
  kdfSalt: text("kdf_salt"),
  /** Its Argon2id parameters, JSON {"alg":"argon2id","m":…,"t":…,"p":…}. */
  kdfParams: text("kdf_params"),
  /** scrypt of SHA-256 of the webKey: what athion.me's sign-in checks (lib/auth/auth-key.ts). */
  webAuthKeyHash: text("web_auth_key_hash"),
  /** scrypt of SHA-256 of the fluxKey: what Flux's routes check. Athion never has the password. */
  fluxAuthKeyHash: text("flux_auth_key_hash"),
  /** Flux's DM vault, sealed with a key only the password derives. Opaque to Athion. */
  dmVault: text("dm_vault"),
  /** How many times the vault was dropped: on every password change, reset and upgrade (not on a key change). */
  dmVaultEpoch: integer("dm_vault_epoch").notNull().default(0),
  dmVaultUpdatedAt: timestamp("dm_vault_updated_at", { withTimezone: true }),
  /**
   * In every athion.me session token; a token below it is no session (lib/auth/session.ts). Goes
   * up with every password change, reset, first password set through Flux, and vault drop.
   */
  sessionGeneration: integer("session_generation").notNull().default(0),
  displayName: text("display_name"),
  role: text("role").notNull().default("member"),
  invitedBy: uuid("invited_by").references((): AnyPgColumn => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("users_kdf_check", sql`(${t.kdfSalt} is null) = (${t.kdfParams} is null)`),
  check("users_web_key_check", sql`${t.webAuthKeyHash} is null or ${t.fluxAuthKeyHash} is not null`),
  check("users_auth_key_check", sql`${t.fluxAuthKeyHash} is null or ${t.kdfSalt} is not null`),
  check("users_one_password_check", sql`${t.passwordHash} is null or ${t.fluxAuthKeyHash} is null`),
  check("users_dm_vault_check", sql`${t.dmVault} is null or ${t.fluxAuthKeyHash} is not null`),
]);

export const inviteCodes = pgTable("invite_codes", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull().unique(),
  issuedBy: uuid("issued_by").references(() => users.id, { onDelete: "set null" }),
  usedBy: uuid("used_by").references(() => users.id, { onDelete: "set null" }),
  usedAt: timestamp("used_at", { withTimezone: true }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Stores SHA-256 hashes of reset tokens (never raw tokens) so a database leak
// can't be used to take over accounts. Tokens are single-use; usedAt is set
// when redeemed and the row is kept so replays return the same "expired" path.
export const passwordResetTokens = pgTable("password_reset_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  /**
   * "reset": the emailed link. "first-password": a token an app keeps for a member who redeemed
   * a setup code there; it chooses their first password, once, while the account has none.
   * "web-key": the emailed link that finishes signing in on athion.me after a password set in
   * Flux (lib/auth/accounts.ts, issueWebKeyLink).
   */
  purpose: text("purpose").notNull().default("reset"),
  /** For "web-key": base64url SHA-256 of the webKey the link was asked for with. */
  keyHash: text("key_hash"),
  /** For "web-key": the account's salt when it was asked for; a password set since voids it. */
  kdfSalt: text("kdf_salt"),
}, (t) => [
  check("password_reset_tokens_web_key_check", sql`${t.purpose} <> 'web-key' or (${t.keyHash} is not null and ${t.kdfSalt} is not null)`),
]);

// One-time setup codes for members the owner adds (lib/setup-codes.ts). Only an HMAC of the
// 12 digits is kept. One use, seven days; a member has at most one open code.
export const setupCodes = pgTable(
  "setup_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    codeHash: text("code_hash").notNull().unique(),
    issuedBy: uuid("issued_by").references(() => users.id, { onDelete: "set null" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    /** Where it was used: "flux", or "web" for athion.me. */
    usedVia: text("used_via"),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("setup_codes_used_check", sql`(${t.usedAt} is null) = (${t.usedVia} is null)`)],
);

// The Accounts page's activity: who added whom, made or revoked a code, used one, chose a
// password, and when (lib/setup-codes.ts).
export const memberEvents = pgTable("member_events", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
  kind: text("kind").notNull(),
  detail: text("detail"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});


// Per-user Jellyfin identity. One row per athion user that has used Athion Prime.
// Created lazily on first /api/prime/jellyfin-token request. The Jellyfin password
// is NOT stored — it's deterministically derived server-side from the athion user
// id + JELLYFIN_USER_PASSWORD_SECRET so it can be reproduced when issuing tokens.
// Device-code activation for Prime on TV: the TV creates a row and polls it;
// the phone (signed-in session) claims the code, which stores a one-shot
// config payload the TV's next poll consumes. Codes are short-lived and
// single-use; pollSecret stops third parties from polling someone else's code.
export const primeDeviceCodes = pgTable("prime_device_codes", {
  code: text("code").primaryKey(),
  pollSecret: text("poll_secret").notNull(),
  status: text("status").notNull().default("pending"), // pending | claimed | consumed
  claimedBy: uuid("claimed_by").references(() => users.id, { onDelete: "set null" }),
  payload: text("payload"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const jellyfinUsers = pgTable("jellyfin_users", {
  athionUserId: uuid("athion_user_id")
    .primaryKey()
    .references((): AnyPgColumn => users.id, { onDelete: "cascade" }),
  jellyfinUserId: text("jellyfin_user_id").notNull().unique(),
  jellyfinUsername: text("jellyfin_username").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Long-lived renewal credential for an activated Prime TV. Only the sha256 of
// the token is stored; the plaintext lives in the device's Keychain and lets
// it silently re-provision a Jellyfin session if its token ever dies.
export const primeDevices = pgTable("prime_devices", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  // The Jellyfin device identity minted at claim ("prime-tv:<uid>:<code>") —
  // renewals reuse it so each TV stays one device record server-side.
  deviceId: text("device_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastRenewedAt: timestamp("last_renewed_at", { withTimezone: true }),
  // Admin kill switch: a revoked row still exists (audit trail) but renew
  // answers 410 and the TV sends itself back to pairing.
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  // Free-text name an admin can give a TV ("Living room"), plus the last time
  // the device touched renew or telemetry.
  label: text("label"),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
});

// Error/crash beacons from Prime devices. Family TVs fail silently otherwise —
// this turns "the app is broken" texts into readable stack context. Pruned to
// a rolling two weeks by the ingest route.
export const primeTelemetry = pgTable("prime_telemetry", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  deviceId: text("device_id"),
  memberName: text("member_name"),
  appVersion: text("app_version"),
  kind: text("kind").notNull(), // error | crash
  message: text("message").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// One-time codes for signing in to Athion apps (Flux) through the browser: the app
// starts a code, the user approves it here, and the app polls for a short-lived
// token it can only use to read who signed in. The table predates this schema
// file's cleanup, so its columns follow the original migration.
//
// A re-auth code (drizzle/0017) is one the app started to have the person confirm
// it's them before something sensitive: it can only be approved with the account's
// password, never with one click.
export const ideAuthCodes = pgTable(
  "ide_auth_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    /** SHA-256 of the token handed to the app, set when the app collects it. */
    token: text("token"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** Set on re-auth codes only: the app that asked, an id in REAUTH_APPS (lib/ide-auth.ts). */
    reauthApp: text("reauth_app"),
    /** Set on re-auth codes only: what is being confirmed, one of that app's action ids ("remove"). */
    reauthAction: text("reauth_action"),
    /** Password checks made against this re-auth code; it stops working at REAUTH_MAX_ATTEMPTS. */
    reauthAttempts: integer("reauth_attempts").notNull().default(0),
    /** When the password check for this re-auth code passed. */
    reauthenticatedAt: timestamp("reauthenticated_at", { withTimezone: true }),
  },
  (t) => [
    // A re-auth code has both an app and an action; only a re-auth code is ever reauthenticated.
    check(
      "ide_auth_codes_reauth_check",
      sql`(${t.reauthApp} is null) = (${t.reauthAction} is null) and (${t.reauthenticatedAt} is null or ${t.reauthApp} is not null)`,
    ),
    // A re-auth code gets its user only from the password check, together with the time it passed.
    check(
      "ide_auth_codes_reauth_user_check",
      sql`${t.reauthApp} is null or (${t.userId} is null) = (${t.reauthenticatedAt} is null)`,
    ),
  ],
);

// athion.me/christmas (drizzle/0019): Noah's Christmas list, open to family without an account.
export const christmasItems = pgTable("christmas_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  note: text("note"),
  wanted: boolean("wanted").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  /** The eBay search the watcher refills this item from (drizzle/0020, lib/christmas-watch.ts). */
  watch: jsonb("watch").$type<EbayWatch>(),
});

export type EbayWatch = {
  /** eBay search words. */
  q: string;
  condition?: "new" | "used";
  maxPrice?: number;
  /** Words a listing title must all contain, and must not contain (case-insensitive). */
  include?: string[];
  exclude?: string[];
  /** How many live eBay listings to keep on the page (default 3). */
  keep?: number;
};

// Where to buy a list item (drizzle/0020). The page links the first live one.
export const christmasLinks = pgTable("christmas_links", {
  id: uuid("id").primaryKey().defaultRandom(),
  itemId: uuid("item_id").notNull().references(() => christmasItems.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  price: text("price"),
  label: text("label"),
  position: integer("position").notNull().default(0),
  kind: text("kind").$type<"store" | "listing" | "search">().notNull().default("store"),
  status: text("status").$type<"live" | "gone">().notNull().default("live"),
  source: text("source").$type<"manual" | "watch">().notNull().default("manual"),
  ebayItemId: text("ebay_item_id"),
  checkedAt: timestamp("checked_at", { withTimezone: true }),
  goneAt: timestamp("gone_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
