import { NextResponse } from "next/server";
import { and, eq, gt, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { ideAuthCodes } from "@/lib/db/schema";
import { REAUTH_MAX_ATTEMPTS, hashToken, isCode, newSecret } from "@/lib/ide-auth";

/**
 * POST { code }: the app's backend checks whether the user has approved yet.
 * pending until approved; once approved, returns a token exactly once. The token
 * can only be used with /api/auth/ide/me, and only until the code expires.
 *
 * A re-auth code that was confirmed with the account's password (../reauth) also says
 * `reauthenticated: true` and when; no other code ever does. One whose password checks
 * were used up answers expired, with `reason: "too_many_attempts"`.
 */
export async function POST(request: Request) {
  const { code } = await request.json().catch(() => ({ code: null }));
  if (!isCode(code)) return NextResponse.json({ status: "expired" }, { status: 410 });

  const [row] = await db
    .select({
      userId: ideAuthCodes.userId,
      usedAt: ideAuthCodes.usedAt,
      reauthAction: ideAuthCodes.reauthAction,
      reauthAttempts: ideAuthCodes.reauthAttempts,
    })
    .from(ideAuthCodes)
    .where(and(eq(ideAuthCodes.code, code), gt(ideAuthCodes.expiresAt, new Date())))
    .limit(1);
  if (!row || row.usedAt) return NextResponse.json({ status: "expired" }, { status: 410 });
  if (!row.userId) {
    if (row.reauthAction !== null && row.reauthAttempts >= REAUTH_MAX_ATTEMPTS) {
      return NextResponse.json({ status: "expired", reason: "too_many_attempts" }, { status: 410 });
    }
    return NextResponse.json({ status: "pending" });
  }

  // Claim the code atomically so two concurrent polls can't both receive a token.
  const token = newSecret();
  const [claimed] = await db
    .update(ideAuthCodes)
    .set({ token: hashToken(token), usedAt: new Date() })
    .where(and(eq(ideAuthCodes.code, code), isNotNull(ideAuthCodes.userId), isNull(ideAuthCodes.usedAt)))
    .returning({ reauthAction: ideAuthCodes.reauthAction, reauthenticatedAt: ideAuthCodes.reauthenticatedAt });
  if (!claimed) return NextResponse.json({ status: "expired" }, { status: 410 });

  if (claimed.reauthAction !== null && claimed.reauthenticatedAt) {
    return NextResponse.json({
      status: "complete",
      token,
      reauthenticated: true,
      reauthenticatedAt: claimed.reauthenticatedAt.toISOString(),
    });
  }
  return NextResponse.json({ status: "complete", token });
}
