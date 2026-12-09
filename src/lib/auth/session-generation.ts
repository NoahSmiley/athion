import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";

/**
 * Whether a verified session token is still a session: its user exists and the token's generation
 * is the user's current one (lib/auth/session.ts). src/proxy.ts asks this on every request, so a
 * session made before a password change or reset ends everywhere, pages and APIs alike.
 */
export async function sessionIsCurrent(userId: string, generation: number): Promise<boolean> {
  const [user] = await db.select({ gen: users.sessionGeneration }).from(users).where(eq(users.id, userId)).limit(1);
  return !!user && generation >= user.gen;
}
