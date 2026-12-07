-- Re-auth codes for app sign-in. An app (Flux) can ask the person to confirm it's
-- them, with their password, before something sensitive such as changing an
-- encryption key. Such a code carries the app's phrase for what is being confirmed
-- ("remove a computer"), counts the password checks made against it (it stops
-- working after five), and records when the password check passed. Only the
-- password route sets reauthenticated_at, and only on a re-auth code.
--
-- Apply before deploying the code that uses these columns.
ALTER TABLE "ide_auth_codes" ADD COLUMN "reauth_action" text;
--> statement-breakpoint
ALTER TABLE "ide_auth_codes" ADD COLUMN "reauth_attempts" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "ide_auth_codes" ADD COLUMN "reauthenticated_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "ide_auth_codes" ADD CONSTRAINT "ide_auth_codes_reauth_check" CHECK ("reauthenticated_at" IS NULL OR "reauth_action" IS NOT NULL);
