import { and, eq, isNotNull, isNull } from "drizzle-orm";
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

/**
 * Whether the user's account is still from before Athion stopped receiving passwords (a bcrypt hash,
 * no Flux verifier: lib/auth/accounts.ts, "legacy"). src/proxy.ts shows such a member athion.me's
 * sign-in even while signed in: signing in there moves the account over with the same password,
 * which Flux apps from before 0.8.5 and the app-confirm page send them to do.
 */
export async function hasOldPassword(userId: string): Promise<boolean> {
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, userId), isNotNull(users.passwordHash), isNull(users.fluxAuthKeyHash)))
    .limit(1);
  return !!user;
}
