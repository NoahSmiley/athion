import { createHash } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { passwordResetTokens, users } from "@/lib/db/schema";

/** An emailed reset link's token as it travels: 32 random bytes, base64url. */
const isResetToken = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);

/**
 * Where a reset token can still be used: unused, unexpired, and for "reset" only (an app's
 * first-password token chooses a first password, never resets one: lib/setup-codes.ts).
 */
export const usableResetToken = (tokenHash: string, now: Date) =>
  and(
    eq(passwordResetTokens.tokenHash, tokenHash),
    eq(passwordResetTokens.purpose, "reset"),
    isNull(passwordResetTokens.usedAt),
    gt(passwordResetTokens.expiresAt, now),
  );

export const resetTokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

/** The account a reset token can still reset, or null. */
export async function resetTokenAccount(token: unknown): Promise<{ userId: string; email: string; username: string | null } | null> {
  if (!isResetToken(token)) return null;
  const [row] = await db
    .select({ userId: passwordResetTokens.userId, email: users.email, username: users.username })
    .from(passwordResetTokens)
    .innerJoin(users, eq(users.id, passwordResetTokens.userId))
    .where(usableResetToken(resetTokenHash(token), new Date()))
    .limit(1);
  return row ?? null;
}
