import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { passwordResetTokens, users } from "@/lib/db/schema";
import { credentialColumns, readCredentials, vaultDropColumns } from "@/lib/auth/accounts";
import { fromThisSite } from "@/lib/ide-auth";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { resetTokenHash, usableResetToken } from "../token";

/**
 * POST { token, salt, kdf, authKey, fluxKeyHash }: sets a new password with the emailed reset
 * link's token. The page checked the password rules and derived, with a fresh salt, the new
 * webKey (`authKey`) and the SHA-256 of its fluxKey; Athion never receives the password. Both
 * verifiers are set; the Flux DM vault is dropped and its epoch moves on, as on every password
 * change (the page says what that means before the member chooses).
 */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const limit = checkRateLimit(`password-reset-confirm:ip:${clientIp(request)}`, 20, 10 * 60 * 1000);
  if (!limit.ok) return NextResponse.json({ error: "Too many tries. Try again later." }, { status: 429 });
  try {
    const body = await request.json().catch(() => null);
    const token: unknown = body?.token;
    if (typeof token !== "string" || !token) return NextResponse.json({ error: "Invalid or expired link" }, { status: 400 });
    const creds = readCredentials(body, "web");
    if (!creds.ok) return NextResponse.json({ error: "Reload the page and try again.", detail: creds.error }, { status: 400 });
    const password = await credentialColumns(creds.credentials);

    // The token is spent and the password set together; of two tries at once, one does both.
    const done = await db.transaction(async (tx) => {
      const now = new Date();
      const [spent] = await tx
        .update(passwordResetTokens)
        .set({ usedAt: now })
        .where(usableResetToken(resetTokenHash(token), now))
        .returning({ userId: passwordResetTokens.userId });
      if (!spent) return false;
      await tx.update(users).set({ ...password, ...vaultDropColumns(), updatedAt: now }).where(eq(users.id, spent.userId));
      return true;
    });
    if (!done) return NextResponse.json({ error: "Invalid or expired link" }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
