import { createHash, randomBytes } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { christmasItems, christmasLinks } from "@/lib/db/schema";

// athion.me/christmas: the founder's Christmas list for family. Items are added for him
// straight into christmas_items (drizzle/0019), with where to buy each in
// christmas_links (drizzle/0020); lib/christmas-watch.ts keeps the eBay ones current. Anyone with the link can mark an item as
// the one they're getting; the browser that marked it keeps a token, and only that token
// unmarks it. The founder's view never says what has been claimed.

export type ListLink = {
  url: string;
  store: string;
  price: string | null;
  label: string | null;
  kind: "store" | "listing" | "search";
};

export type ListItem = {
  id: string;
  title: string;
  /** Live places to buy it, best first: the title links to the first. */
  links: ListLink[];
  note: string | null;
  wanted: boolean;
  /** null when nobody has it, or when the founder is looking. */
  claim: { by: string | null } | null;
};

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

const STORES: Record<string, string> = {
  "amazon.com": "Amazon",
  "ebay.com": "eBay",
  "bhphotovideo.com": "B&H",
  "sweetwater.com": "Sweetwater",
  "penn-elcom.com": "Penn Elcom",
  "kendallhoward.com": "Kendall Howard",
  "etsy.com": "Etsy",
  "tomford.com": "Tom Ford",
  "tomfordbeauty.com": "Tom Ford",
  "nordstrom.com": "Nordstrom",
  "sephora.com": "Sephora",
  "reverb.com": "Reverb",
  "newegg.com": "Newegg",
  "corsair.com": "Corsair",
  "pelican.com": "Pelican",
  "philips.com": "Philips",
  "usa.philips.com": "Philips",
  "bestbuy.com": "Best Buy",
  "target.com": "Target",
  "walmart.com": "Walmart",
  "fullcompass.com": "Full Compass",
  "uaudio.com": "Universal Audio",
  "seagate.com": "Seagate",
  "rackfinity.com": "Rackfinity",
  "serverrack.com": "ServerRack",
  "cobrafoaminserts.com": "Cobra Foam",
};

/** The store's name from a link: "Amazon", "B&H", or the bare host for one not listed. */
export function storeOf(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^(www|smile|m)\./, "");
    return STORES[host] ?? host;
  } catch {
    return "Link";
  }
}

const KIND_ORDER = { store: 0, listing: 1, search: 2 } as const;

export async function listItems(forOwner: boolean): Promise<ListItem[]> {
  const rows = await db.select().from(christmasItems).orderBy(desc(christmasItems.wanted), asc(christmasItems.createdAt));
  const links = rows.length
    ? await db
        .select()
        .from(christmasLinks)
        .where(and(inArray(christmasLinks.itemId, rows.map((r) => r.id)), eq(christmasLinks.status, "live")))
        .orderBy(asc(christmasLinks.position), asc(christmasLinks.createdAt))
    : [];
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    links: links
      .filter((l) => l.itemId === r.id)
      .sort((a, b) => a.position - b.position || KIND_ORDER[a.kind] - KIND_ORDER[b.kind])
      .map((l) => ({ url: l.url, store: storeOf(l.url), price: l.price, label: l.label, kind: l.kind })),
    note: r.note,
    wanted: r.wanted,
    claim: forOwner || !r.claimedAt ? null : { by: r.claimedBy },
  }));
}

/** Marks an unclaimed item; returns the token that can unmark it, or null if it's taken or gone. */
export async function claimItem(id: string, by: string | null): Promise<string | null> {
  const token = randomBytes(24).toString("base64url");
  const done = await db
    .update(christmasItems)
    .set({ claimedBy: by, claimTokenHash: hash(token), claimedAt: new Date() })
    .where(and(eq(christmasItems.id, id), isNull(christmasItems.claimedAt)))
    .returning({ id: christmasItems.id });
  return done.length ? token : null;
}

/** Unmarks an item, only with the token its claim was made with. */
export async function unclaimItem(id: string, token: string): Promise<boolean> {
  const done = await db
    .update(christmasItems)
    .set({ claimedBy: null, claimTokenHash: null, claimedAt: null })
    .where(and(eq(christmasItems.id, id), eq(christmasItems.claimTokenHash, hash(token))))
    .returning({ id: christmasItems.id });
  return done.length > 0;
}
