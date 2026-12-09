import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { signToken, verifyToken } from "./jwt";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";

const COOKIE_NAME = "auth_token";

export type SessionUser = {
  id: string;
  email: string;
  username: string | null;
  displayName: string | null;
  role: string;
};

/**
 * The signed-in user, or null. A token whose session generation is below the user's is no session:
 * the generation goes up whenever the password changes or is reset, or the Flux DM vault is
 * dropped (lib/auth/accounts.ts), so every athion.me session made before that ends.
 */
export async function getSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = await verifyToken(token);
  if (!payload?.sub) return null;

  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      username: users.username,
      displayName: users.displayName,
      role: users.role,
      sessionGeneration: users.sessionGeneration,
    })
    .from(users)
    .where(eq(users.id, payload.sub))
    .limit(1);

  if (!user || payload.gen < user.sessionGeneration) return null;
  const { sessionGeneration: _, ...session } = user;
  return session;
}

/** Signs the browser in as `userId` at the user's current session generation; the token, for callers that also return it. */
export async function startSession(userId: string): Promise<string> {
  const [user] = await db.select({ gen: users.sessionGeneration }).from(users).where(eq(users.id, userId)).limit(1);
  const token = await signToken(userId, user?.gen ?? 0);
  await setSessionCookie(token);
  return token;
}

export async function setSessionCookie(token: string) {
  const cookieStore = await cookies();
  const isProduction = process.env.NODE_ENV === "production";
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 days
    ...(isProduction && { domain: ".athion.me" }),
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  const isProduction = process.env.NODE_ENV === "production";
  const options = {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  } as const;
  cookieStore.set(COOKIE_NAME, "", options);
  if (isProduction) {
    cookieStore.set(COOKIE_NAME, "", { ...options, domain: ".athion.me" });
  }
}
