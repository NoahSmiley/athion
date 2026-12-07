-- Re-auth codes for app sign-in. An app's server (Flux's) can ask the person to confirm
-- it's them, with their password, before something sensitive such as changing an
-- encryption key. Such a code names the app and what is being confirmed, both ids from
-- Athion's own list (REAUTH_APPS in src/lib/ide-auth.ts, which has the words the page
-- shows), counts the password checks made against it (it stops working after five), and
-- records when the password check passed. Only the password route sets user_id and
-- reauthenticated_at on a re-auth code, and it sets both at once.
--
-- Apply before deploying the code that uses these columns.
ALTER TABLE "ide_auth_codes" ADD COLUMN "reauth_app" text;
--> statement-breakpoint
ALTER TABLE "ide_auth_codes" ADD COLUMN "reauth_action" text;
--> statement-breakpoint
ALTER TABLE "ide_auth_codes" ADD COLUMN "reauth_attempts" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "ide_auth_codes" ADD COLUMN "reauthenticated_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "ide_auth_codes" ADD CONSTRAINT "ide_auth_codes_reauth_check" CHECK (("reauth_app" IS NULL) = ("reauth_action" IS NULL) AND ("reauthenticated_at" IS NULL OR "reauth_app" IS NOT NULL));
--> statement-breakpoint
ALTER TABLE "ide_auth_codes" ADD CONSTRAINT "ide_auth_codes_reauth_user_check" CHECK ("reauth_app" IS NULL OR ("user_id" IS NULL) = ("reauthenticated_at" IS NULL));
