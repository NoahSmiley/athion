import { NextResponse } from "next/server";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { ideAuthCodes } from "@/lib/db/schema";
import { getCurrentUser } from "@/lib/auth/roles";
import { fromThisSite, isCode } from "@/lib/ide-auth";
import { checkApproveAttempt, retryAfter } from "@/lib/rate-limit";

/**
 * POST { code }: the signed-in user approves an app's sign-in from the approval page.
 * Re-auth codes are refused here: only the password check (../reauth) completes them.
 * Each approval makes an app session, so a browser session can make at most 10 an hour per
 * account, and an address 30 (rate-limit.ts, checkApproveAttempt): 429 `{ reason: "busy" }`.
 */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { code } = await request.json().catch(() => ({ code: null }));
  if (!isCode(code)) return NextResponse.json({ error: "Invalid code" }, { status: 400 });

  const limit = checkApproveAttempt(request, user.id);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many sign-ins approved. Try again later.", reason: "busy" },
      { status: 429, headers: retryAfter(limit.retryAfterMs) },
    );
  }

  const approved = await db
    .update(ideAuthCodes)
    .set({ userId: user.id })
    .where(
      and(
        eq(ideAuthCodes.code, code),
        gt(ideAuthCodes.expiresAt, new Date()),
        isNull(ideAuthCodes.userId),
        isNull(ideAuthCodes.reauthAction),
      ),
    )
    .returning({ id: ideAuthCodes.id });
  if (approved.length === 0) {
    const [row] = await db
      .select({ reauthAction: ideAuthCodes.reauthAction })
      .from(ideAuthCodes)
      .where(eq(ideAuthCodes.code, code))
      .limit(1);
    if (row && row.reauthAction !== null) {
      return NextResponse.json(
        { error: "This needs your password. Reload the page to enter it.", reason: "password_required" },
        { status: 403 },
      );
    }
    return NextResponse.json({ error: "This sign-in link has expired or was already used." }, { status: 410 });
  }
  return NextResponse.json({ ok: true });
}
