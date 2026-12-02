import { NextResponse } from "next/server";
import { and, eq, gt, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { ideAuthCodes } from "@/lib/db/schema";
import { hashToken, isCode, newSecret } from "@/lib/ide-auth";

/**
 * POST { code }: the app's backend checks whether the user has approved yet.
 * pending until approved; once approved, returns a token exactly once. The token
 * can only be used with /api/auth/ide/me, and only until the code expires.
 */
export async function POST(request: Request) {
  const { code } = await request.json().catch(() => ({ code: null }));
  if (!isCode(code)) return NextResponse.json({ status: "expired" }, { status: 410 });

  const [row] = await db
    .select({ userId: ideAuthCodes.userId, usedAt: ideAuthCodes.usedAt })
    .from(ideAuthCodes)
    .where(and(eq(ideAuthCodes.code, code), gt(ideAuthCodes.expiresAt, new Date())))
    .limit(1);
  if (!row || row.usedAt) return NextResponse.json({ status: "expired" }, { status: 410 });
  if (!row.userId) return NextResponse.json({ status: "pending" });

  // Claim the code atomically so two concurrent polls can't both receive a token.
  const token = newSecret();
  const claimed = await db
    .update(ideAuthCodes)
    .set({ token: hashToken(token), usedAt: new Date() })
    .where(and(eq(ideAuthCodes.code, code), isNotNull(ideAuthCodes.userId), isNull(ideAuthCodes.usedAt)))
    .returning({ id: ideAuthCodes.id });
  if (claimed.length === 0) return NextResponse.json({ status: "expired" }, { status: 410 });

  return NextResponse.json({ status: "complete", token });
}
