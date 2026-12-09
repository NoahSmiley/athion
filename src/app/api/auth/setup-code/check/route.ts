import { NextResponse } from "next/server";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { REFUSALS, checkSetupCode } from "@/lib/setup-codes";
import { doorLimit } from "../door";

/**
 * POST { code } from athion.me's door: whose setup code it is, without spending it, so the door
 * can greet them and ask for a password. `{ ok, name, email, username, replaces }`, or
 * `{ error, reason }` as lib/setup-codes.ts's REFUSALS. `username` is for the password rules (a
 * password can't contain it); `replaces` says the account already has a password, which the new
 * one replaces, losing Flux's DM history as a reset by email does, so the door can say so.
 * Counts against the address's door tries and, failing, the hour's.
 */
export async function POST(request: Request) {
  const limit = checkRateLimit(`setup-code:ip:${clientIp(request)}`, doorLimit.tries, doorLimit.windowMs);
  if (!limit.ok) return NextResponse.json({ error: REFUSALS.busy.error, reason: "busy" }, { status: 429 });

  const body = await request.json().catch(() => null);
  const result = await checkSetupCode(body?.code);
  if (!result.ok) {
    const { status, error } = REFUSALS[result.reason];
    return NextResponse.json({ error, reason: result.reason }, { status });
  }
  const first = result.member.name.trim().split(/\s+/)[0] || null;
  return NextResponse.json({
    ok: true,
    name: first,
    email: result.member.email,
    username: result.member.username,
    replaces: result.member.hasPassword,
  });
}
