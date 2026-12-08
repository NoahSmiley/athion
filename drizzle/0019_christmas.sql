-- Noah's Christmas list at athion.me/christmas. Open to anyone with the link (family);
-- only the founder adds, edits or removes items. Anyone can mark an item as theirs to
-- get. The founder's own view never shows who claimed what.
--
-- claim_token_hash is SHA-256 of a random token kept in the claimer's browser, so only
-- whoever marked an item can unmark it.
CREATE TABLE "christmas_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"url" text,
	"price" text,
	"note" text,
	"wanted" boolean DEFAULT false NOT NULL,
	"claimed_by" text,
	"claim_token_hash" text,
	"claimed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "christmas_items_claim_check" CHECK (("claimed_at" IS NULL) = ("claim_token_hash" IS NULL))
);
