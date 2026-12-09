import { NextResponse } from "next/server";
import { fromThisSite } from "@/lib/ide-auth";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { resetTokenAccount } from "../token";

/**
 * POST { token }: whose an emailed reset link is, while it still works, `{ ok, email, username }`:
 * the page names the account and keeps them out of the new password (the password rules). Only
 * whoever received the email has the token. 400 "Invalid or expired link" otherwise.
 */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const limit = checkRateLimit(`password-reset-confirm:ip:${clientIp(request)}`, 20, 10 * 60 * 1000);
  if (!limit.ok) return NextResponse.json({ error: "Too many tries. Try again later." }, { status: 429 });
  const body = await request.json().catch(() => null);
  const account = await resetTokenAccount(body?.token);
  if (!account) return NextResponse.json({ error: "This link has expired or was already used. Ask for a new one." }, { status: 400 });
  return NextResponse.json({ ok: true, email: account.email, username: account.username });
}
