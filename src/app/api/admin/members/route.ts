import { NextResponse } from "next/server";
import { eq, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { getFounderUser } from "@/lib/auth/roles";
import { fromThisSite } from "@/lib/ide-auth";
import { ensureUser } from "@/lib/jellyfin/admin";
import { addMember, formatSetupCode } from "@/lib/setup-codes";
import { isValidUsername } from "@/lib/username";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Postgres's unique violation, however drizzle wraps it. */
const isUniqueViolation = (e: unknown) => {
  const err = e as { code?: string; cause?: { code?: string } } | null;
  return err?.code === "23505" || err?.cause?.code === "23505";
};

/**
 * POST { name, username, email }: the founder adds a member (Admin > Accounts). Makes the account
 * with no password, their Jellyfin user (as Prime would on first use; if Jellyfin can't be
 * reached, Prime still makes it then), and a setup code, shown in this answer only:
 * `{ member, code: { digits, expiresAt }, jellyfin: "ready" | "later" }`. 409 for a taken email or
 * username, 400 for a field that isn't valid.
 */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const founder = await getFounderUser();
  if (!founder) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const username = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!name || name.length > 64) return NextResponse.json({ error: "Enter a name.", field: "name" }, { status: 400 });
  if (!isValidUsername(username)) {
    return NextResponse.json(
      { error: "Usernames are 2 to 32 lowercase letters, digits, - and _, and some are reserved.", field: "username" },
      { status: 400 },
    );
  }
  if (!EMAIL.test(email) || email.length > 254) return NextResponse.json({ error: "Enter an email address.", field: "email" }, { status: 400 });

  const [taken] = await db
    .select({ email: users.email, username: users.username })
    .from(users)
    .where(or(eq(users.email, email), eq(users.username, username)))
    .limit(1);
  if (taken) {
    const field = taken.email === email ? "email" : "username";
    return NextResponse.json({ error: field === "email" ? "That email already has an account." : "That username is taken.", field }, { status: 409 });
  }

  let added;
  try {
    added = await addMember({ name, username, email }, founder.id);
  } catch (e) {
    if (isUniqueViolation(e)) return NextResponse.json({ error: "That email or username was just taken." }, { status: 409 });
    throw e;
  }

  let jellyfin: "ready" | "later" = "ready";
  try {
    await ensureUser(added.member.id, added.member.username);
  } catch (e) {
    jellyfin = "later";
    console.error(`Jellyfin user for ${added.member.username} not made now; Prime makes it on first use:`, e instanceof Error ? e.message : e);
  }

  return NextResponse.json(
    {
      member: { id: added.member.id, name: added.member.name, username: added.member.username, email: added.member.email },
      code: { digits: formatSetupCode(added.code), expiresAt: added.expiresAt.toISOString() },
      jellyfin,
    },
    { status: 201 },
  );
}
