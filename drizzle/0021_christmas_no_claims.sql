-- The list no longer lets family mark what they're getting (Noah's call): the claim
-- columns from 0019 go.
ALTER TABLE "christmas_items" DROP CONSTRAINT "christmas_items_claim_check";
--> statement-breakpoint
ALTER TABLE "christmas_items" DROP COLUMN "claimed_by";
--> statement-breakpoint
ALTER TABLE "christmas_items" DROP COLUMN "claim_token_hash";
--> statement-breakpoint
ALTER TABLE "christmas_items" DROP COLUMN "claimed_at";
