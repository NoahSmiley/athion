import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { christmasItems, christmasLinks, type EbayWatch } from "@/lib/db/schema";

// Keeps the Christmas list's eBay links current, through eBay's Browse API (eBay turns
// away scrapers, headless browsers included). Run by christmas-watch.timer on CT 109
// via POST /api/christmas/watch. Each run:
//   1. checks every live eBay listing link; one that has ended or sold out is marked
//      gone and drops off the page;
//   2. for an item with a watch, tops it back up to `keep` live listings (ahead of
//      the hand-added links) from the cheapest matching Buy It Now listings (title words, condition, price cap,
//      seller feedback), and makes sure it has a plain eBay search link as a last resort.
// Needs EBAY_CLIENT_ID and EBAY_CLIENT_SECRET (a production keyset from
// developer.ebay.com). Without them only step 2's search link is done.

const API = "https://api.ebay.com";
const MARKET = { "X-EBAY-C-MARKETPLACE-ID": "EBAY_US" };
const MIN_FEEDBACK_PCT = 98;
const MIN_FEEDBACK_SCORE = 50;

let token: { value: string; until: number } | null = null;

async function appToken(): Promise<string | null> {
  const id = process.env.EBAY_CLIENT_ID, secret = process.env.EBAY_CLIENT_SECRET;
  if (!id || !secret) return null;
  if (token && token.until > Date.now() + 60_000) return token.value;
  const res = await fetch(`${API}/identity/v1/oauth2/token`, {
    method: "POST",
    headers: { authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`, "content-type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials&scope=https%3A%2F%2Fapi.ebay.com%2Foauth%2Fapi_scope",
  });
  if (!res.ok) throw new Error(`eBay token: ${res.status} ${await res.text()}`);
  const body = (await res.json()) as { access_token: string; expires_in: number };
  token = { value: body.access_token, until: Date.now() + body.expires_in * 1000 };
  return token.value;
}

/** "$1,234" for whole dollars, "$12.99" otherwise. */
export function money(n: number): string {
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
}

/** The legacy (numeric) item id in an eBay listing URL. */
export function ebayIdOf(url: string): string | null {
  return /ebay\.com\/itm\/(?:[^/?#]*\/)?(\d{9,15})/.exec(url)?.[1] ?? null;
}

/** A plain eBay search for a watch: Buy It Now, the right condition, cheapest first with shipping. */
export function searchUrl(w: EbayWatch): string {
  const words = [w.q, ...(w.exclude ?? []).map((x) => `-${x.includes(" ") ? `"${x}"` : x}`)].join(" ");
  const u = new URL("https://www.ebay.com/sch/i.html");
  u.searchParams.set("_nkw", words);
  u.searchParams.set("LH_BIN", "1");
  u.searchParams.set("_sop", "15");
  if (w.condition === "new") u.searchParams.set("LH_ItemCondition", "1000");
  if (w.condition === "used") u.searchParams.set("LH_ItemCondition", "3000");
  if (w.maxPrice) u.searchParams.set("_udhi", String(w.maxPrice));
  return u.toString();
}

type Summary = {
  legacyItemId?: string;
  title: string;
  itemWebUrl: string;
  price?: { value: string };
  shippingOptions?: { shippingCost?: { value: string } }[];
  seller?: { feedbackPercentage?: string; feedbackScore?: number };
  buyingOptions?: string[];
};

/** Whether a search result fits the watch: every include word, no exclude word, a trusted seller, under the cap. */
export function fits(s: Summary, w: EbayWatch): boolean {
  const t = s.title.toLowerCase();
  if (!(w.include ?? []).every((x) => t.includes(x.toLowerCase()))) return false;
  if ((w.exclude ?? []).some((x) => t.includes(x.toLowerCase()))) return false;
  if (!s.buyingOptions?.includes("FIXED_PRICE")) return false;
  if (Number(s.seller?.feedbackPercentage ?? 0) < MIN_FEEDBACK_PCT || (s.seller?.feedbackScore ?? 0) < MIN_FEEDBACK_SCORE) return false;
  if (w.maxPrice && total(s) > w.maxPrice) return false;
  return true;
}

const total = (s: Summary) => Number(s.price?.value ?? Infinity) + Number(s.shippingOptions?.[0]?.shippingCost?.value ?? 0);

/** One listing's state: live with its price, gone, or unknown (try again next run). */
async function check(id: string, auth: string): Promise<{ state: "live"; price: number } | { state: "gone" } | { state: "unknown" }> {
  const res = await fetch(`${API}/buy/browse/v1/item/get_item_by_legacy_id?legacy_item_id=${id}`, { headers: { authorization: `Bearer ${auth}`, ...MARKET } });
  if (res.status === 404) return { state: "gone" };
  const body = (await res.json().catch(() => null)) as {
    errors?: { errorId: number }[];
    price?: { value: string };
    itemEndDate?: string;
    estimatedAvailabilities?: { estimatedAvailabilityStatus?: string }[];
  } | null;
  if (!res.ok || !body) {
    // 11001: no such item (ended, removed). 11006: a listing with variations, still live.
    if (body?.errors?.some((e) => e.errorId === 11001)) return { state: "gone" };
    return { state: "unknown" };
  }
  if (body.itemEndDate && Date.parse(body.itemEndDate) < Date.now()) return { state: "gone" };
  if (body.estimatedAvailabilities?.every((a) => a.estimatedAvailabilityStatus === "OUT_OF_STOCK")) return { state: "gone" };
  return { state: "live", price: Number(body.price?.value) };
}

async function search(w: EbayWatch, auth: string): Promise<Summary[]> {
  const filter = ["buyingOptions:{FIXED_PRICE}", "deliveryCountry:US", "priceCurrency:USD"];
  if (w.condition === "new") filter.push("conditions:{NEW}");
  if (w.condition === "used") filter.push("conditions:{USED}");
  if (w.maxPrice) filter.push(`price:[..${w.maxPrice}]`);
  const u = new URL(`${API}/buy/browse/v1/item_summary/search`);
  u.searchParams.set("q", w.q);
  u.searchParams.set("filter", filter.join(","));
  u.searchParams.set("sort", "price");
  u.searchParams.set("limit", "100");
  const res = await fetch(u, { headers: { authorization: `Bearer ${auth}`, ...MARKET } });
  if (!res.ok) throw new Error(`eBay search "${w.q}": ${res.status} ${await res.text()}`);
  const body = (await res.json()) as { itemSummaries?: Summary[] };
  return (body.itemSummaries ?? []).filter((s) => fits(s, w)).sort((a, b) => total(a) - total(b));
}

export type WatchReport = { ebay: "ready" | "not configured"; checked: number; gone: string[]; added: string[]; errors: string[] };

export async function runWatch(): Promise<WatchReport> {
  const report: WatchReport = { ebay: "not configured", checked: 0, gone: [], added: [], errors: [] };
  const items = await db.select().from(christmasItems);
  const byId = new Map(items.map((i) => [i.id, i]));
  const links = items.length ? await db.select().from(christmasLinks).where(inArray(christmasLinks.itemId, items.map((i) => i.id))) : [];

  // Listing links added by hand carry their id in the URL.
  for (const l of links) {
    if (l.kind === "listing" && !l.ebayItemId) {
      const id = ebayIdOf(l.url);
      if (id) { await db.update(christmasLinks).set({ ebayItemId: id }).where(eq(christmasLinks.id, l.id)); l.ebayItemId = id; }
    }
  }

  // Every watched item keeps a search link, whatever else happens.
  for (const item of items) {
    if (!item.watch || links.some((l) => l.itemId === item.id && l.kind === "search")) continue;
    await db.insert(christmasLinks).values({ itemId: item.id, url: searchUrl(item.watch), kind: "search", label: "More on eBay", position: 100, source: "watch" });
  }

  const auth = await appToken().catch((e) => { report.errors.push(String(e)); return null; });
  if (!auth) return report;
  report.ebay = "ready";

  // 1. Check the live listings.
  for (const l of links.filter((x) => x.kind === "listing" && x.status === "live" && x.ebayItemId)) {
    try {
      const r = await check(l.ebayItemId!, auth);
      report.checked++;
      if (r.state === "gone") {
        await db.update(christmasLinks).set({ status: "gone", goneAt: new Date(), checkedAt: new Date() }).where(eq(christmasLinks.id, l.id));
        l.status = "gone";
        report.gone.push(`${byId.get(l.itemId)?.title}: ${l.url}`);
      } else if (r.state === "live") {
        await db.update(christmasLinks).set({ price: Number.isFinite(r.price) ? money(r.price) : l.price, checkedAt: new Date() }).where(eq(christmasLinks.id, l.id));
      }
    } catch (e) {
      report.errors.push(`check ${l.ebayItemId}: ${e}`);
    }
  }

  // 2. Top watched items back up.
  for (const item of items.filter((i) => i.watch)) {
    const w = item.watch!;
    const mine = links.filter((l) => l.itemId === item.id);
    const live = mine.filter((l) => l.kind === "listing" && l.status === "live").length;
    const want = (w.keep ?? 3) - live;
    if (want <= 0) continue;
    try {
      const seen = new Set(mine.map((l) => l.ebayItemId).filter(Boolean));
      const fresh = (await search(w, auth)).filter((s) => s.legacyItemId && !seen.has(s.legacyItemId)).slice(0, want);
      for (const s of fresh) {
        const url = `https://www.ebay.com/itm/${s.legacyItemId}`;
        await db
          .insert(christmasLinks)
          .values({ itemId: item.id, url, kind: "listing", ebayItemId: s.legacyItemId!, price: money(total(s)), label: w.condition === "used" ? "Used" : w.condition === "new" ? "New" : null, position: 5, source: "watch", checkedAt: new Date() })
          .onConflictDoNothing();
        report.added.push(`${item.title}: ${s.title} ${money(total(s))} ${url}`);
      }
    } catch (e) {
      report.errors.push(String(e));
    }
  }
  return report;
}

