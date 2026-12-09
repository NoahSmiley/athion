import { NextResponse } from "next/server";
import { isAuthKey } from "@/lib/auth/kdf";
import { signToken } from "@/lib/auth/jwt";
import { setSessionCookie } from "@/lib/auth/session";
import { completeWebKey, webKeyLink } from "@/lib/auth/web-key";
import { fromThisSite } from "@/lib/ide-auth";
import { checkPasswordAttempt, checkRateLimit, clientIp, recordPasswordFailure, retryAfter } from "@/lib/rate-limit";

const GONE = "This link has expired or was already used. Sign in again to get a new one.";

/**
 * POST { token, authKey }: finishes signing in on athion.me after a password set in Flux, from the
 * emailed link. `authKey` is the webKey the link's page derived from the password typed on it; it
 * must be the one the link was asked for with (lib/auth/web-key.ts). Then the web verifier is set
 * from it, the link is spent, and the browser is signed in: `{ ok }`. 401 `{ reason: "mismatch" }`
 * for another password (counted as a wrong password; the link stays); 400 `{ reason: "gone" }`.
 */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const tries = checkRateLimit(`web-key-link:ip:${clientIp(request)}`, 20, 10 * 60 * 1000);
  if (!tries.ok) return NextResponse.json({ error: "Too many tries. Try again later.", reason: "busy" }, { status: 429 });
  const body = await request.json().catch(() => null);
  const link = await webKeyLink(body?.token);
  if (!link) return NextResponse.json({ error: GONE, reason: "gone" }, { status: 400 });
  if (!isAuthKey(body?.authKey)) return NextResponse.json({ error: "Reload the page and try again." }, { status: 400 });
  const limit = checkPasswordAttempt(request, link.account.email);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many tries. Wait a few minutes and try again.", reason: "busy" }, { status: 429, headers: retryAfter(limit.retryAfterMs) });
  }

  const done = await completeWebKey(link, body.authKey);
  if (!done.ok && done.reason === "mismatch") {
    recordPasswordFailure(link.account.email);
    return NextResponse.json({ error: "That isn't the password you signed in with.", reason: "mismatch" }, { status: 401 });
  }
  if (!done.ok) return NextResponse.json({ error: GONE, reason: "gone" }, { status: 400 });
  await setSessionCookie(await signToken(done.account.id));
  return NextResponse.json({ ok: true });
}
