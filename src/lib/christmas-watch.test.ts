import assert from "node:assert/strict";
import test from "node:test";
import { ebayIdOf, fits, money, searchUrl } from "./christmas-watch";

const listing = (over: Record<string, unknown> = {}) => ({
  legacyItemId: "123456789012",
  title: "Universal Audio Apollo Twin X USB DUO Heritage Edition",
  itemWebUrl: "https://www.ebay.com/itm/123456789012",
  price: { value: "650.00" },
  shippingOptions: [{ shippingCost: { value: "25.00" } }],
  seller: { feedbackPercentage: "99.6", feedbackScore: 812 },
  buyingOptions: ["FIXED_PRICE", "BEST_OFFER"],
  ...over,
});
const watch = { q: "apollo twin x usb duo", condition: "used" as const, maxPrice: 800, include: ["usb", "duo"], exclude: ["quad", "thunderbolt", "for parts"] };

test("listing ids come out of every eBay URL shape", () => {
  assert.equal(ebayIdOf("https://www.ebay.com/itm/226512345678"), "226512345678");
  assert.equal(ebayIdOf("https://www.ebay.com/itm/Apollo-Twin-X/226512345678?hash=x"), "226512345678");
  assert.equal(ebayIdOf("https://www.ebay.com/sch/i.html?_nkw=apollo"), null);
});

test("a listing fits only with every word, no excluded word, a trusted seller, under the cap", () => {
  assert.equal(fits(listing(), watch), true);
  assert.equal(fits(listing({ title: "Apollo Twin X QUAD USB" }), watch), false);
  assert.equal(fits(listing({ title: "Apollo Twin X DUO Thunderbolt" }), watch), false);
  assert.equal(fits(listing({ title: "Apollo Twin X DUO" }), watch), false, "missing usb");
  assert.equal(fits(listing({ seller: { feedbackPercentage: "96.0", feedbackScore: 900 } }), watch), false);
  assert.equal(fits(listing({ seller: { feedbackPercentage: "100", feedbackScore: 3 } }), watch), false);
  assert.equal(fits(listing({ price: { value: "790.00" } }), watch), false, "790 + 25 shipping is over 800");
  assert.equal(fits(listing({ buyingOptions: ["AUCTION"] }), watch), false);
});

test("the fallback search is Buy It Now, cheapest with shipping, and carries the exclusions", () => {
  const u = new URL(searchUrl({ ...watch, exclude: ["quad", "for parts"] }));
  assert.equal(u.searchParams.get("_nkw"), 'apollo twin x usb duo -quad -"for parts"');
  assert.equal(u.searchParams.get("LH_BIN"), "1");
  assert.equal(u.searchParams.get("_sop"), "15");
  assert.equal(u.searchParams.get("LH_ItemCondition"), "3000");
  assert.equal(u.searchParams.get("_udhi"), "800");
});

test("prices read like a store's", () => {
  assert.equal(money(449), "$449");
  assert.equal(money(1299.5), "$1,299.50");
});
