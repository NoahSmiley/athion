-- Members the owner adds himself (Admin > Accounts > Add a member). Their account starts
-- without a password, and a one-time setup code signs them in: in Flux (no password at
-- all), or at athion.me (where they choose one). src/lib/setup-codes.ts has the rules.
--
-- Apply before deploying the code that uses these tables.

-- An account made by the owner has no password until its member chooses one. Signing in
-- with a password, and confirming with one, already refuse an account without one.
ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;
--> statement-breakpoint

-- Setup codes: 12 digits, never stored: code_hash is HMAC-SHA-256 of the digits keyed with
-- the server's JWT_SECRET. One use, seven days. used_via says where it was used ("flux", or
-- "web" for athion.me). A member has at most one open code: a new one revokes the last.
CREATE TABLE "setup_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"code_hash" text NOT NULL UNIQUE,
	"issued_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"used_via" text,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "setup_codes_used_check" CHECK (("used_at" IS NULL) = ("used_via" IS NULL))
);
--> statement-breakpoint
CREATE INDEX "setup_codes_user_id_idx" ON "setup_codes" ("user_id");
--> statement-breakpoint

-- What a password reset token is for: "reset" (the emailed link), or "first-password", a
-- token an app keeps for a member who redeemed a code there, which chooses their first
-- password once and only while the account has none.
ALTER TABLE "password_reset_tokens" ADD COLUMN "purpose" text DEFAULT 'reset' NOT NULL;
--> statement-breakpoint

-- The Accounts page's activity: who added whom, made or revoked a code, used one, chose a
-- password, and when. Kept for good.
CREATE TABLE "member_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
	"actor_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
	"kind" text NOT NULL,
	"detail" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "member_events_created_at_idx" ON "member_events" ("created_at");
