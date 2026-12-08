import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runWatch } from "@/lib/christmas-watch";

/**
 * POST: one run of the Christmas list's eBay watcher (lib/christmas-watch.ts). Only for
 * christmas-watch.timer on CT 109, which calls the app directly on localhost with
 * `Authorization: Bearer $CHRISTMAS_WATCH_SECRET`. Anything that came through Caddy
 * (it sets X-Forwarded-For) is refused, secret or not.
 */
export async function POST(request: Request) {
  const secret = process.env.CHRISTMAS_WATCH_SECRET;
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  const ok = !!secret && given.length === secret.length && timingSafeEqual(Buffer.from(given), Buffer.from(secret));
  if (!ok || request.headers.get("x-forwarded-for")) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(await runWatch());
}
