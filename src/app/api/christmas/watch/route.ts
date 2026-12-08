import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runWatch } from "@/lib/christmas-watch";

/**
 * POST: one run of the Christmas list's eBay watcher (lib/christmas-watch.ts). Only for
 * christmas-watch.timer on CT 109, which calls the app directly on localhost with
 * `Authorization: Bearer $CHRISTMAS_WATCH_SECRET`. Anything that came through Caddy is
 * refused, secret or not: Caddy overwrites X-Forwarded-For with the client's address,
 * while Next itself stamps a direct call with the loopback one.
 */
const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const direct = (request: Request) =>
  (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",").every((a) => LOOPBACK.has(a.trim()));

export async function POST(request: Request) {
  const secret = process.env.CHRISTMAS_WATCH_SECRET;
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  const ok = !!secret && given.length === secret.length && timingSafeEqual(Buffer.from(given), Buffer.from(secret));
  if (!ok || !direct(request)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(await runWatch());
}
