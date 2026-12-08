import { createHash, randomBytes } from "node:crypto";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { christmasItems } from "@/lib/db/schema";

// athion.me/christmas: the founder's Christmas list for family. Items are added for him
// straight into christmas_items (drizzle/0019). Anyone with the link can mark an item as
// the one they're getting; the browser that marked it keeps a token, and only that token
// unmarks it. The founder's view never says what has been claimed.

export type ListItem = {
  id: string;
  title: string;
  url: string | null;
  store: string | null;
  price: string | null;
  note: string | null;
  wanted: boolean;
  /** null when nobody has it, or when the founder is looking. */
  claim: { by: string | null } | null;
};

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** The store's name from a link: "amazon.com", "rei.com". */
export function storeOf(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "").replace(/^smile\./, "");
  } catch {
    return null;
  }
}

export async function listItems(forOwner: boolean): Promise<ListItem[]> {
  const rows = await db.select().from(christmasItems).orderBy(desc(christmasItems.wanted), asc(christmasItems.createdAt));
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    url: r.url,
    store: storeOf(r.url),
    price: r.price,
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
