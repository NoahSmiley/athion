-- Athion stops receiving passwords (docs/PASSWORD_VAULT.md). Each page and app derives keys from
-- the password with Argon2id and sends only its own: athion.me's pages a webKey, the Flux app a
-- fluxKey. Athion keeps a slow hash of each (two verifiers). The same password also derives the key
-- to Flux's DM vault, which Athion stores but can't open.
--
-- Existing rows: every new column is null, dm_vault_epoch is 0, and password_hash (bcrypt) is
-- left as it is. An account keeps its bcrypt hash until its one-time upgrade on athion.me, where
-- the old password is checked one last time and a new one is chosen; the verifiers come from the
-- new password only. Website sessions already signed in are untouched.
--
-- Apply before deploying the code that uses these columns.

-- The account's Argon2id salt (16 bytes, base64url) and parameters (JSON), set together.
ALTER TABLE "users" ADD COLUMN "kdf_salt" text;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "kdf_params" text;
--> statement-breakpoint

-- scrypt$32768$8$1$<salt>$<hash> of SHA-256 of each key (src/lib/auth/auth-key.ts): the webKey,
-- which athion.me's sign-in checks, and the fluxKey, which Flux's routes check.
ALTER TABLE "users" ADD COLUMN "web_auth_key_hash" text;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "flux_auth_key_hash" text;
--> statement-breakpoint

-- Flux's DM vault: "v1.<iv>.<sealed>", opaque to Athion. The epoch counts the times it was
-- dropped: it goes up by 1, and the vault is cleared, on every password change, reset by email,
-- one-time upgrade and setup code claimed over a password. A key change replaces the vault in
-- place and leaves the epoch as it is.
ALTER TABLE "users" ADD COLUMN "dm_vault" text;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "dm_vault_epoch" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "dm_vault_updated_at" timestamp with time zone;
--> statement-breakpoint

ALTER TABLE "users" ADD CONSTRAINT "users_kdf_check" CHECK (("kdf_salt" IS NULL) = ("kdf_params" IS NULL));
--> statement-breakpoint
-- A web verifier only with a flux one. A password set through Flux sets the flux verifier alone
-- and clears the web one, which the member's next sign-in on athion.me sets by email.
ALTER TABLE "users" ADD CONSTRAINT "users_web_key_check" CHECK ("web_auth_key_hash" IS NULL OR "flux_auth_key_hash" IS NOT NULL);
--> statement-breakpoint
-- Verifiers only with the salt and parameters their keys were derived with.
ALTER TABLE "users" ADD CONSTRAINT "users_auth_key_check" CHECK ("flux_auth_key_hash" IS NULL OR "kdf_salt" IS NOT NULL);
--> statement-breakpoint
-- The upgrade drops the bcrypt hash: an account never has both.
ALTER TABLE "users" ADD CONSTRAINT "users_one_password_check" CHECK ("password_hash" IS NULL OR "flux_auth_key_hash" IS NULL);
--> statement-breakpoint
-- A vault only for an account whose password derives its key.
ALTER TABLE "users" ADD CONSTRAINT "users_dm_vault_check" CHECK ("dm_vault" IS NULL OR "flux_auth_key_hash" IS NOT NULL);
--> statement-breakpoint

-- The emailed link that finishes signing in on athion.me after a password set in Flux ("web-key"
-- tokens): what it was asked for with, SHA-256 of a webKey, and the account's salt at the time (a
-- password set since voids it). Null for every other kind of token, and on every existing row.
ALTER TABLE "password_reset_tokens" ADD COLUMN "key_hash" text;
--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ADD COLUMN "kdf_salt" text;
--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_web_key_check" CHECK ("purpose" <> 'web-key' OR ("key_hash" IS NOT NULL AND "kdf_salt" IS NOT NULL));