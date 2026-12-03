import { count } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";

// What the landing page shows people who are not members: the size of the
// library and of the membership. Music and film are counted live from Jellyfin
// (cached ten minutes); audiobooks and radio come from Audiobookshelf, which
// this box has no token for, so they are a dated snapshot.

export type LibraryCounts = {
  tracks: number;
  albums: number;
  films: number;
  series: number;
  episodes: number;
  audiobooks: number;
  audiobookHours: number;
  radioNights: number;
  countedAt: number; // ms epoch of the Jellyfin count, or of the snapshot
  live: boolean;
};

// Counted 2026-12-02 from Jellyfin /Items/Counts and absdatabase.sqlite.
const SNAPSHOT: LibraryCounts = {
  tracks: 14205,
  albums: 1122,
  films: 61,
  series: 16,
  episodes: 1897,
  audiobooks: 53,
  audiobookHours: 1054,
  radioNights: 1615,
  countedAt: Date.UTC(2026, 11, 2, 20, 0),
  live: false,
};

const TTL = 10 * 60 * 1000;
let cached: LibraryCounts | null = null;
let inflight: Promise<LibraryCounts> | null = null;

async function countJellyfin(): Promise<LibraryCounts> {
  const url = process.env.JELLYFIN_URL?.replace(/\/$/, "");
  const token = process.env.JELLYFIN_ADMIN_TOKEN;
  if (!url || !token) return SNAPSHOT;
  try {
    const r = await fetch(`${url}/Items/Counts`, {
      headers: { "X-Emby-Token": token },
      signal: AbortSignal.timeout(2500),
      cache: "no-store",
    });
    if (!r.ok) return cached ?? SNAPSHOT;
    const c = (await r.json()) as Record<string, number>;
    // A library mid-rescan can briefly report zero; keep the last good figure.
    if (!c.SongCount || !c.MovieCount) return cached ?? SNAPSHOT;
    return {
      ...SNAPSHOT,
      tracks: c.SongCount,
      albums: c.AlbumCount,
      films: c.MovieCount,
      series: c.SeriesCount,
      episodes: c.EpisodeCount,
      countedAt: Date.now(),
      live: true,
    };
  } catch {
    return cached ?? SNAPSHOT;
  }
}

export async function getLibraryCounts(): Promise<LibraryCounts> {
  if (cached && cached.live && Date.now() - cached.countedAt < TTL) return cached;
  inflight ??= countJellyfin().finally(() => (inflight = null));
  cached = await inflight;
  return cached;
}

let members: number | null = null;

// Null when the database can't answer quickly; the page then leaves the
// sentence out rather than wait on it or print a wrong number.
export async function getMemberCount(): Promise<number | null> {
  const query = db
    .select({ n: count() })
    .from(users)
    .then(([row]) => (members = row?.n ?? members))
    .catch(() => members);
  const late = new Promise<number | null>((resolve) => setTimeout(() => resolve(members), 1500));
  return Promise.race([query, late]);
}

const words = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

// "There are four members." Small numbers read better as words.
export function spell(n: number): string {
  return n < words.length ? words[n] : n.toLocaleString("en-US");
}
