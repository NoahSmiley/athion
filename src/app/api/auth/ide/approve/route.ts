import { NextResponse } from "next/server";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { ideAuthCodes } from "@/lib/db/schema";
import { getCurrentUser } from "@/lib/auth/roles";
import { isCode } from "@/lib/ide-auth";

/** POST { code }: the signed-in user approves an app's sign-in from the approval page. */
export async function POST(request: Request) {
  // The session cookie is SameSite=Lax, so other sites can't post here with it; checking
  // the origin as well keeps it that way if the cookie settings ever change. The origin is
  // compared with the Host the browser sent (Caddy passes it through), not request.url:
  // behind the proxy request.url is always localhost:3000.
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin && new URL(origin).host !== host) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { code } = await request.json().catch(() => ({ code: null }));
  if (!isCode(code)) return NextResponse.json({ error: "Invalid code" }, { status: 400 });

  const approved = await db
    .update(ideAuthCodes)
    .set({ userId: user.id })
    .where(and(eq(ideAuthCodes.code, code), gt(ideAuthCodes.expiresAt, new Date()), isNull(ideAuthCodes.userId)))
    .returning({ id: ideAuthCodes.id });
  if (approved.length === 0) {
    return NextResponse.json({ error: "This sign-in link has expired or was already used." }, { status: 410 });
  }
  return NextResponse.json({ ok: true });
}
