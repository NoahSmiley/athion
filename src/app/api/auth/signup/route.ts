import { NextResponse } from "next/server";
import { and, count, eq, isNull, gt, lte } from "drizzle-orm";
import { db } from "@/lib/db";
import { users, inviteCodes } from "@/lib/db/schema";
import { credentialColumns, readCredentials } from "@/lib/auth/accounts";
import { signToken } from "@/lib/auth/jwt";
import { setSessionCookie } from "@/lib/auth/session";
import { fromThisSite } from "@/lib/ide-auth";
import { pickUniqueUsername } from "@/lib/username";

/**
 * POST { email, displayName, inviteCode, salt, kdf, authKey, fluxKeyHash }: accepts an invitation.
 * The page checked the password rules, chose a fresh salt and derived from the password its webKey
 * (`authKey`) and the SHA-256 of its fluxKey; Athion never receives the password, and keeps a
 * verifier of each (docs/PASSWORD_VAULT.md).
 */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  try {
    const body = await request.json();
    const { email, displayName, inviteCode } = body ?? {};

    if (typeof email !== "string" || !email.trim() || typeof inviteCode !== "string" || !inviteCode) {
      return NextResponse.json({ error: "Email, password, and invite code are required" }, { status: 400 });
    }
    const creds = readCredentials(body, "web");
    if (!creds.ok) return NextResponse.json({ error: "Reload the page and try again.", detail: creds.error }, { status: 400 });

    const codes = await db
      .select()
      .from(inviteCodes)
      .where(and(
        eq(inviteCodes.code, inviteCode),
        isNull(inviteCodes.usedAt),
        isNull(inviteCodes.revokedAt),
        gt(inviteCodes.expiresAt, new Date()),
      ))
      .limit(1);
    const code = codes[0];
    if (!code) {
      return NextResponse.json({ error: "Invalid, expired, or already-used invite code" }, { status: 403 });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);
    if (existing.length > 0) {
      return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
    }

    const password = await credentialColumns(creds.credentials);
    const usernameBase = displayName ? String(displayName) : normalizedEmail.split("@")[0];
    const username = await pickUniqueUsername(usernameBase);

    const inserted = await db
      .insert(users)
      .values({
        email: normalizedEmail,
        ...password,
        displayName: displayName || null,
        username,
        invitedBy: code.issuedBy,
      })
      .returning();
    const user = inserted[0];

    await db
      .update(inviteCodes)
      .set({ usedBy: user.id, usedAt: new Date() })
      .where(eq(inviteCodes.id, code.id));

    // Members are numbered in the order they joined; the door shows the number.
    const [seat] = await db.select({ n: count() }).from(users).where(lte(users.createdAt, user.createdAt));

    const token = await signToken(user.id);
    await setSessionCookie(token);

    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        displayName: user.displayName,
      },
      memberNumber: seat?.n ?? null,
    });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
