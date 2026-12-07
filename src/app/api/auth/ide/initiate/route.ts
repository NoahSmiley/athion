import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ideAuthCodes } from "@/lib/db/schema";
import { CODE_TTL_MS, MAX_INITIATE_BODY, hasAppSecret, newSecret, parseInitiateBody, takeInitiateBudget, type InitiateBody } from "@/lib/ide-auth";

/**
 * POST: an app starts a sign-in. Called server-to-server by the app's backend.
 * With {"reauth": {"app": "<id>", "action": "<id>"}} it starts a re-auth code instead: the
 * person has to confirm it's them with their password (see lib/ide-auth.ts). Only the app's
 * backend can ask for one: it sends the app's secret as `Authorization: Bearer <secret>`.
 *
 * Every request counts against a rate limit first (takeInitiateBudget): an app's own server
 * against the app's re-auth budget or its sign-in budget, by what it asks for, so sign-ins can't
 * use up approvals; anyone else, a missing or wrong secret included, against its address. Only
 * the first MAX_INITIATE_BODY bytes of the body are read before that.
 */
export async function POST(request: Request) {
  const body = await readBody(request);
  const limit = takeInitiateBudget(request, body.ok && body.reauth !== null);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "retry-after": String(Math.max(1, Math.ceil(limit.retryAfterMs / 1000))) } },
    );
  }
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

/** The body, parsed, read no further than MAX_INITIATE_BODY bytes. */
async function readBody(request: Request): Promise<InitiateBody> {
  const reader = request.body?.getReader();
  if (!reader) return parseInitiateBody("");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_INITIATE_BODY) {
        await reader.cancel().catch(() => {});
        return { ok: false, error: "The request body is too large." };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, error: "The request body couldn't be read." };
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return parseInitiateBody(new TextDecoder().decode(bytes));
}
