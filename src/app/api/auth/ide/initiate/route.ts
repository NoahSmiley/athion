import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ideAuthCodes } from "@/lib/db/schema";
import { CODE_TTL_MS, hasAppSecret, newSecret, parseInitiateBody } from "@/lib/ide-auth";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

/**
 * POST: an app starts a sign-in. Called server-to-server by the app's backend.
 * With {"reauth": {"app": "<id>", "action": "<id>"}} it starts a re-auth code instead: the
 * person has to confirm it's them with their password (see lib/ide-auth.ts). Only the app's
 * backend can ask for one: it sends the app's secret as `Authorization: Bearer <secret>`.
 */
export async function POST(request: Request) {
  const limit = checkRateLimit(`ide-initiate:${clientIp(request)}`, 30, 60_000);
  if (!limit.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

  const raw = await request.text().catch(() => null);
  const body = raw === null ? ({ ok: false, error: "The request body couldn't be read." } as const) : parseInitiateBody(raw);
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: 400 });
  if (body.reauth && !hasAppSecret(request, body.reauth.app)) {
    return NextResponse.json(
      { error: "Only the app's own server can ask for this." },
      { status: 401, headers: { "www-authenticate": "Bearer" } },
    );
  }

  const code = newSecret();
  const expiresAt = new Date(Date.now() + CODE_TTL_MS);
  await db.insert(ideAuthCodes).values({
    code,
    expiresAt,
    reauthApp: body.reauth?.app ?? null,
    reauthAction: body.reauth?.action ?? null,
  });
  return NextResponse.json({
    code,
    expiresAt: expiresAt.toISOString(),
    ...(body.reauth && { reauth: { app: body.reauth.app, action: body.reauth.action } }),
  });
}
