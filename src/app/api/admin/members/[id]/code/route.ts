import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { getFounderUser } from "@/lib/auth/roles";
import { fromThisSite } from "@/lib/ide-auth";
import { formatSetupCode, issueSetupCode, nameOf, revokeSetupCodes } from "@/lib/setup-codes";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Context = { params: Promise<{ id: string }> };

/** The founder, the member the path names, or the answer that stops the request. */
async function target(request: Request, context: Context) {
  if (!fromThisSite(request)) return { stop: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  const founder = await getFounderUser();
  if (!founder) return { stop: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  const { id } = await context.params;
  const [member] = UUID.test(id)
    ? await db.select({ id: users.id, email: users.email, username: users.username, displayName: users.displayName }).from(users).where(eq(users.id, id)).limit(1)
    : [];
  if (!member) return { stop: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  return { founder, member };
}

/**
 * POST: a new setup code for the member (the owner's "New code", which is how a code is sent
 * again). Any open one stops working. `{ name, code: { digits, expiresAt } }`, shown this once.
 * Any member can be given one, a member with a password too: at athion.me's door it replaces a
 * forgotten password.
 */
export async function POST(request: Request, context: Context) {
  const t = await target(request, context);
  if ("stop" in t) return t.stop;
  const { code, expiresAt } = await issueSetupCode(db, t.member.id, t.founder.id);
  return NextResponse.json({ name: nameOf(t.member), code: { digits: formatSetupCode(code), expiresAt: expiresAt.toISOString() } }, { status: 201 });
}

/** DELETE: the member's open setup code stops working. 404 when there is none. */
export async function DELETE(request: Request, context: Context) {
  const t = await target(request, context);
  if ("stop" in t) return t.stop;
  const revoked = await revokeSetupCodes(t.member.id, t.founder.id);
  return revoked ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "There's no open code to revoke." }, { status: 404 });
}
