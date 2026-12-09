import { NextResponse } from "next/server";
import { fromThisSite } from "@/lib/ide-auth";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { firstPasswordState, isFirstPasswordToken, sha256Hex } from "@/lib/setup-codes";
import { FIRST_PASSWORD_REFUSALS, firstPasswordLimit } from "../refusals";

/**
 * POST { token }: whose a first-password token is, if it can still choose their password, so the
 * page can say "Choose a password for riley@example.com" and otherwise ask for the password as
 * usual. `{ ok, account: { name, email, username } }`, or `{ error, reason }` as POST ../ refuses.
 */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const limit = checkRateLimit(`first-password:ip:${clientIp(request)}`, firstPasswordLimit.tries, firstPasswordLimit.windowMs);
  if (!limit.ok) return NextResponse.json({ error: "Too many tries. Try again later.", reason: "busy" }, { status: 429 });

  const body = await request.json().catch(() => null);
  if (!isFirstPasswordToken(body?.token)) return NextResponse.json(FIRST_PASSWORD_REFUSALS.invalid.body, { status: 410 });
  const state = await firstPasswordState(sha256Hex(body.token));
  if (!state.ok) {
    const { status, body: reply } = FIRST_PASSWORD_REFUSALS[state.reason];
    return NextResponse.json(reply, { status });
  }
  // The username is for the password rules: a password can't contain it.
  return NextResponse.json({ ok: true, account: { name: state.member.name, email: state.member.email, username: state.member.username } });
}
