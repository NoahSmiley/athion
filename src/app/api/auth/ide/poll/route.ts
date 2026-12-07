import { NextResponse } from "next/server";
import { and, eq, gt, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { ideAuthCodes } from "@/lib/db/schema";
import { REAUTH_MAX_ATTEMPTS, hasAppSecret, hashToken, isCode, newSecret } from "@/lib/ide-auth";

/**
 * POST { code }: the app's backend checks whether the user has approved yet.
 * pending until approved; once approved, returns a token exactly once. The token
 * can only be used with /api/auth/ide/me, and only until the code expires.
 *
 * A re-auth code answers only to its app's backend, which sends the app's secret as
 * `Authorization: Bearer <secret>`; anyone else gets 403 `{"status": "forbidden", "kind":
 * "reauth"}` and the code stays as it was, so whoever saw its link can neither use it nor
 * spend it. Its answers say `"kind": "reauth"`, and once the account's password confirmed it
 * (../reauth), `reauthenticated: true`, when, and what for. No other code ever says either.
 * One whose password checks were used up answers expired, with `reason: "too_many_attempts"`.
 */
export async function POST(request: Request) {
  const { code } = await request.json().catch(() => ({ code: null }));
  if (!isCode(code)) return NextResponse.json({ status: "expired" }, { status: 410 });

  const [row] = await db
    .select({
      userId: ideAuthCodes.userId,
      usedAt: ideAuthCodes.usedAt,
      expiresAt: ideAuthCodes.expiresAt,
      reauthApp: ideAuthCodes.reauthApp,
      reauthAttempts: ideAuthCodes.reauthAttempts,
    })
    .from(ideAuthCodes)
    .where(eq(ideAuthCodes.code, code))
    .limit(1);
  if (!row) return NextResponse.json({ status: "expired" }, { status: 410 });

  const reauth = row.reauthApp !== null;
  if (reauth && !hasAppSecret(request, row.reauthApp!)) {
    return NextResponse.json({ status: "forbidden", kind: "reauth" }, { status: 403 });
  }
  const kind = reauth ? { kind: "reauth" } : {};
  if (row.usedAt || row.expiresAt <= new Date()) return NextResponse.json({ status: "expired", ...kind }, { status: 410 });
  if (!row.userId) {
    if (reauth && row.reauthAttempts >= REAUTH_MAX_ATTEMPTS) {
      return NextResponse.json({ status: "expired", reason: "too_many_attempts", ...kind }, { status: 410 });
    }
    return NextResponse.json({ status: "pending", ...kind });
  }

  // Claim the code atomically so two concurrent polls can't both receive a token.
  const token = newSecret();
  const [claimed] = await db
    .update(ideAuthCodes)
    .set({ token: hashToken(token), usedAt: new Date() })
    .where(
      and(
        eq(ideAuthCodes.code, code),
        isNotNull(ideAuthCodes.userId),
        isNull(ideAuthCodes.usedAt),
        gt(ideAuthCodes.expiresAt, new Date()),
      ),
    )
    .returning({
      reauthApp: ideAuthCodes.reauthApp,
      reauthAction: ideAuthCodes.reauthAction,
      reauthenticatedAt: ideAuthCodes.reauthenticatedAt,
    });
  if (!claimed) return NextResponse.json({ status: "expired", ...kind }, { status: 410 });

  if (claimed.reauthApp !== null) {
    // Only the password check gives a re-auth code its user, and it stamps the time with it
    // (the database holds the two together): a re-auth code never completes as a sign-in.
    if (!claimed.reauthenticatedAt) return NextResponse.json({ status: "expired", kind: "reauth" }, { status: 410 });
    return NextResponse.json({
      status: "complete",
      token,
      kind: "reauth",
      reauth: { app: claimed.reauthApp, action: claimed.reauthAction },
      reauthenticated: true,
      reauthenticatedAt: claimed.reauthenticatedAt.toISOString(),
    });
  }
  return NextResponse.json({ status: "complete", token });
}
