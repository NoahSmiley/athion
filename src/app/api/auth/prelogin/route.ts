import { NextResponse } from "next/server";
import { prelogin, readLogin } from "@/lib/auth/accounts";
import { fromThisSite } from "@/lib/ide-auth";
import { checkPreloginAttempt, retryAfter } from "@/lib/rate-limit";

/**
 * POST { login } (an email or a username): the salt and Argon2id parameters to derive this
 * account's authKey with, `{ salt, kdf }`. A login that names no account gets a salt as well, made
 * from the login with a server secret, so the answer doesn't say whether the account exists
 * (lib/auth/accounts.ts, prelogin). 30 per address every 10 minutes.
 */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const limit = checkPreloginAttempt(request);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many tries. Wait a few minutes and try again.", reason: "busy" }, { status: 429, headers: retryAfter(limit.retryAfterMs) });
  }
  const body = await request.json().catch(() => null);
  const login = readLogin(body?.login);
  if (!login) return NextResponse.json({ error: "Enter your email or username." }, { status: 400 });
  return NextResponse.json(await prelogin(login));
}
