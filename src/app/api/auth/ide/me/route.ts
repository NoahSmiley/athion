import { NextResponse } from "next/server";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/lib/db";
import { ideAuthCodes, users } from "@/lib/db/schema";
import { hashToken } from "@/lib/ide-auth";

/** GET with `Authorization: Bearer <token>`: who signed in, for the app that collected the token. */
export async function GET(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [row] = await db
    .select({ email: users.email, displayName: users.displayName, username: users.username })
    .from(ideAuthCodes)
    .innerJoin(users, eq(users.id, ideAuthCodes.userId))
    .where(and(eq(ideAuthCodes.token, hashToken(token)), gt(ideAuthCodes.expiresAt, new Date())))
    .limit(1);
  if (!row) return NextResponse.json({ error: "Invalid token" }, { status: 401 });

  return NextResponse.json({
    email: row.email,
    displayName: row.displayName || row.username || row.email.split("@")[0],
  });
}
