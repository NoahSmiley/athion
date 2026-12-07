import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ideAuthCodes } from "@/lib/db/schema";
import { CODE_TTL_MS, newSecret, parseInitiateBody } from "@/lib/ide-auth";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

/**
 * POST: an app starts a sign-in. Called server-to-server by the app's backend.
 * With {"reauth": {"action": "<phrase>"}} it starts a re-auth code instead: the person
 * has to confirm it's them with their password (see lib/ide-auth.ts).
 */
export async function POST(request: Request) {
  const limit = checkRateLimit(`ide-initiate:${clientIp(request)}`, 30, 60_000);
  if (!limit.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

  const raw = await request.text().catch(() => null);
  const body = raw === null ? ({ ok: false, error: "The request body couldn't be read." } as const) : parseInitiateBody(raw);
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: 400 });

  const code = newSecret();
  const expiresAt = new Date(Date.now() + CODE_TTL_MS);
  await db.insert(ideAuthCodes).values({ code, expiresAt, reauthAction: body.reauthAction });
  return NextResponse.json({
    code,
    expiresAt: expiresAt.toISOString(),
    ...(body.reauthAction !== null && { reauth: { action: body.reauthAction } }),
  });
}
