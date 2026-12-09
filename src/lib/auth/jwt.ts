import { SignJWT, jwtVerify } from "jose";

const secret = new TextEncoder().encode(process.env.JWT_SECRET!);

/**
 * An athion.me session token for a user at their current session generation (`gen`): the token
 * stops being a session once the user's generation goes past it (a password change or reset; see
 * lib/auth/session.ts). Tokens from before generations carry none and count as generation 0.
 */
export async function signToken(userId: string, generation: number): Promise<string> {
  return new SignJWT({ sub: userId, gen: generation })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secret);
}

export type SessionToken = { sub: string; gen: number };

export async function verifyToken(token: string): Promise<SessionToken | null> {
  try {
    const { payload } = await jwtVerify(token, secret);
    if (typeof payload.sub !== "string") return null;
    const gen = typeof payload.gen === "number" && Number.isSafeInteger(payload.gen) ? payload.gen : 0;
    return { sub: payload.sub, gen };
  } catch {
    return null;
  }
}
