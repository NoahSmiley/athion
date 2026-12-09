import { NextResponse } from "next/server";
import { webKeyLink } from "@/lib/auth/web-key";
import { fromThisSite } from "@/lib/ide-auth";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

/**
 * POST { token }: whose the emailed "finish signing in" link is, while it can still be used,
 * `{ ok, email }`, so the page can ask for that account's password (with its salt, from the
 * pre-login). Only whoever received the email has the token. 400 when the link is used, expired, or
 * a password was set since it was sent.
 */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const limit = checkRateLimit(`web-key-link:ip:${clientIp(request)}`, 20, 10 * 60 * 1000);
  if (!limit.ok) return NextResponse.json({ error: "Too many tries. Try again later.", reason: "busy" }, { status: 429 });
  const body = await request.json().catch(() => null);
  const link = await webKeyLink(body?.token);
  if (!link) return NextResponse.json({ error: "This link has expired or was already used. Sign in again to get a new one.", reason: "gone" }, { status: 400 });
  return NextResponse.json({ ok: true, email: link.account.email });
}
