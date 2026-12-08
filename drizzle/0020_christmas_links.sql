-- An item on the Christmas list can be bought in more than one place. Each place is a
-- link; the page sends family to the first live one and lists the rest. eBay listings
-- are checked by the watcher (src/lib/christmas-watch.ts): one that ends or sells out
-- is marked gone and drops off the page. An item with a watch (an eBay search) gets
-- fresh listings added when it runs low, and keeps a search link that never runs out.
CREATE TABLE "christmas_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"item_id" uuid NOT NULL REFERENCES "christmas_items"("id") ON DELETE CASCADE,
	"url" text NOT NULL,
	"price" text,
	"label" text,
	"position" integer DEFAULT 0 NOT NULL,
	-- "store": a product page; "listing": one eBay listing; "search": an eBay search.
	"kind" text DEFAULT 'store' NOT NULL,
	-- "live" or "gone". Only eBay listings are ever marked gone.
	"status" text DEFAULT 'live' NOT NULL,
	-- "manual" (added by hand) or "watch" (added by the watcher).
	"source" text DEFAULT 'manual' NOT NULL,
	"ebay_item_id" text,
	"checked_at" timestamp with time zone,
	"gone_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "christmas_links_kind_check" CHECK ("kind" IN ('store', 'listing', 'search')),
	CONSTRAINT "christmas_links_status_check" CHECK ("status" IN ('live', 'gone')),
	CONSTRAINT "christmas_links_source_check" CHECK ("source" IN ('manual', 'watch'))
);
--> statement-breakpoint
CREATE INDEX "christmas_links_item_id_idx" ON "christmas_links" ("item_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "christmas_links_item_ebay_idx" ON "christmas_links" ("item_id", "ebay_item_id") WHERE "ebay_item_id" IS NOT NULL;
--> statement-breakpoint

-- Links live in christmas_links now (the table has no rows yet, so nothing moves).
ALTER TABLE "christmas_items" DROP COLUMN "url";
--> statement-breakpoint
ALTER TABLE "christmas_items" DROP COLUMN "price";
--> statement-breakpoint

-- The eBay search the watcher refills an item from, as JSON:
-- { "q": "apollo twin x usb", "condition": "new" | "used", "maxPrice": 900,
--   "include": ["usb"], "exclude": ["thunderbolt", "quad"], "keep": 3 }
ALTER TABLE "christmas_items" ADD COLUMN "watch" jsonb;
