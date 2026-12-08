import { NextResponse } from "next/server";
import { count, eq, lte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { hashPassword } from "@/lib/auth/password";
import { signToken } from "@/lib/auth/jwt";
import { setSessionCookie } from "@/lib/auth/session";
import { fromThisSite } from "@/lib/ide-auth";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { REFUSALS, redeemSetupCode } from "@/lib/setup-codes";
import { doorLimit } from "../door";

/**
 * POST { code, password } from athion.me's door: the member chooses a password with their setup
 * code. Spends the code, sets the password (replacing any: a new code from the owner is how a
 * forgotten one is replaced) and signs the browser in. `{ ok, name, memberNumber }`, or
 * `{ error, reason }` as lib/setup-codes.ts's REFUSALS.
 */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const limit = checkRateLimit(`setup-code:ip:${clientIp(request)}`, doorLimit.tries, doorLimit.windowMs);
  if (!limit.ok) return NextResponse.json({ error: REFUSALS.busy.error, reason: "busy" }, { status: 429 });

  const body = await request.json().catch(() => null);
  const password: unknown = body?.password;
  if (typeof password !== "string" || password.length < 8) {
    return NextResponse.json({ error: "Choose a password of at least 8 characters.", reason: "password" }, { status: 400 });
  }

  const result = await redeemSetupCode(body?.code, "web", { passwordHash: await hashPassword(password) });
  if (!result.ok) {
    const { status, error } = REFUSALS[result.reason];
    return NextResponse.json({ error, reason: result.reason }, { status });
  }

  await setSessionCookie(await signToken(result.member.id));
  // Members are numbered in the order they joined, as the door greets anyone accepting an invitation.
  const joined = db.select({ createdAt: users.createdAt }).from(users).where(eq(users.id, result.member.id));
  const [seat] = await db.select({ n: count() }).from(users).where(lte(users.createdAt, sql`(${joined})`));
  return NextResponse.json({ ok: true, name: result.member.name, memberNumber: seat?.n ?? null });
}
