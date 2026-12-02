import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ideAuthCodes } from "@/lib/db/schema";
import { CODE_TTL_MS, newSecret } from "@/lib/ide-auth";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

/** POST: an app starts a sign-in. Called server-to-server by the app's backend. */
export async function POST(request: Request) {
  const limit = checkRateLimit(`ide-initiate:${clientIp(request)}`, 30, 60_000);
  if (!limit.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

  const code = newSecret();
  const expiresAt = new Date(Date.now() + CODE_TTL_MS);
  await db.insert(ideAuthCodes).values({ code, expiresAt });
  return NextResponse.json({ code, expiresAt: expiresAt.toISOString() });
}
