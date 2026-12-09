-- Athion stops receiving passwords (docs/PASSWORD_VAULT.md). Each page and app derives an authKey
-- from the password with Argon2id and sends only that; Athion keeps a slow hash of it. The same
-- password also derives the key to Flux's DM vault, which Athion stores but can't open.
--
-- Existing rows: every new column is null, dm_vault_epoch is 0, and password_hash (bcrypt) is
-- left as it is. An account keeps working with its bcrypt hash until its next sign-in on
-- athion.me, which replaces it with auth_key_hash (the last time Athion sees that password).
-- Website sessions already signed in are untouched.
--
-- Apply before deploying the code that uses these columns.

-- The account's Argon2id salt (16 bytes, base64url) and parameters (JSON), set together.
ALTER TABLE "users" ADD COLUMN "kdf_salt" text;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "kdf_params" text;
--> statement-breakpoint

-- scrypt$32768$8$1$<salt>$<hash> of the authKey (src/lib/auth/auth-key.ts).
ALTER TABLE "users" ADD COLUMN "auth_key_hash" text;
--> statement-breakpoint

-- Flux's DM vault: "v1.<iv>.<sealed>", opaque to Athion. The epoch goes up, and the vault is
-- cleared, whenever the password is replaced without the old one (a reset by email, a new setup
-- code at the door), so a Flux computer can't store a vault made before that.
ALTER TABLE "users" ADD COLUMN "dm_vault" text;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "dm_vault_epoch" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "dm_vault_updated_at" timestamp with time zone;
--> statement-breakpoint

ALTER TABLE "users" ADD CONSTRAINT "users_kdf_check" CHECK (("kdf_salt" IS NULL) = ("kdf_params" IS NULL));
--> statement-breakpoint
-- An auth key hash only with the salt and parameters it was derived with.
ALTER TABLE "users" ADD CONSTRAINT "users_auth_key_check" CHECK ("auth_key_hash" IS NULL OR "kdf_salt" IS NOT NULL);
--> statement-breakpoint
-- Upgrading drops the bcrypt hash: an account never has both.
ALTER TABLE "users" ADD CONSTRAINT "users_one_password_check" CHECK ("password_hash" IS NULL OR "auth_key_hash" IS NULL);
--> statement-breakpoint
-- A vault only for an account whose password derives its key.
ALTER TABLE "users" ADD CONSTRAINT "users_dm_vault_check" CHECK ("dm_vault" IS NULL OR "auth_key_hash" IS NOT NULL);
