import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { inviteCodes, users } from "@/lib/db/schema";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

// Checks an invitation code without spending it, so the landing page can open
// the door before asking for an email and password. Returns the first name of
// the member who issued it. Codes are 72 random bits; the limit is for noise.
export async function POST(request: Request) {
  const limit = checkRateLimit(`invite-check:${clientIp(request)}`, 12, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many tries. Wait a few minutes and try again." }, { status: 429 });
  }

  let code = "";
  try {
    const body = await request.json();
    code = typeof body?.code === "string" ? body.code.trim() : "";
  } catch {
    // fall through to the empty-code answer
  }
  if (!code || code.length > 64) {
    return NextResponse.json({ error: "That code isn't valid." }, { status: 404 });
  }

  const [row] = await db
    .select({
      usedAt: inviteCodes.usedAt,
      revokedAt: inviteCodes.revokedAt,
      expiresAt: inviteCodes.expiresAt,
      displayName: users.displayName,
      username: users.username,
    })
    .from(inviteCodes)
    .leftJoin(users, eq(users.id, inviteCodes.issuedBy))
    .where(eq(inviteCodes.code, code))
    .limit(1);

  if (!row || row.revokedAt) {
    return NextResponse.json({ error: "That code isn't valid." }, { status: 404 });
  }
  if (row.usedAt) {
    return NextResponse.json({ error: "That invitation has already been accepted." }, { status: 410 });
  }
  if (row.expiresAt.getTime() < Date.now()) {
    return NextResponse.json({ error: "That invitation has expired. Ask whoever sent it for a new one." }, { status: 410 });
  }

  const name = (row.displayName ?? row.username ?? "").trim().split(/\s+/)[0] || null;
  return NextResponse.json({ ok: true, from: name, expiresAt: row.expiresAt });
}
