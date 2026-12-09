import { createHash, createHmac, randomInt } from "node:crypto";
import { and, desc, eq, gt, inArray, isNull, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/lib/db";
import { memberEvents, passwordResetTokens, setupCodes, users } from "@/lib/db/schema";
import { countRateLimit, rateLimitReached } from "@/lib/rate-limit";
import { credentialColumns, endSessionsColumns, vaultDropColumns, type Credentials } from "@/lib/auth/accounts";

// Setup codes: how the owner brings a friend in without asking them to make an account. He adds
// the member (Admin > Accounts), which makes the account with no password and a code he hands
// over. The code signs them in once: in Flux, where Flux's server redeems it with its app
// secret (no password at all), or at athion.me's door, where they choose a password.
//
// - 12 digits, read as three groups of four. About 40 bits.
// - Never stored: only HMAC-SHA-256 of the digits, keyed with JWT_SECRET, so a copy of the
//   database alone can't be searched for them (a plain hash of 40 bits can).
// - One use, SETUP_CODE_TTL_MS. A member has at most one open code: a new one revokes it.
// - Every failed try, from anywhere, counts against FAILED_TRIES_PER_HOUR for all of Athion;
//   past it every code is refused until the hour is over, right ones included. That bounds
//   guessing whatever the number of addresses: at most 16,800 tries in a code's life.

/** How long a setup code works. */
export const SETUP_CODE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * How long an app's first-password commitment works, and only while the account has no password.
 * The app keeps a token T; its credential is hex SHA-256(T), and Athion keeps only the commitment,
 * hex SHA-256(credential), from the code's redemption. Choosing the password presents the
 * credential; it is used once and then deleted.
 */
export const FIRST_PASSWORD_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** Failed tries (wrong, used, expired or revoked codes), from anywhere, before codes stop for the hour. */
export const FAILED_TRIES_PER_HOUR = 100;

const HOUR_MS = 60 * 60 * 1000;
const FAILURES = "setup-code:failures";

/** A new code: 12 digits, each of 10^12 equally likely. */
export function newSetupCode(): string {
  return String(randomInt(0, 1e12)).padStart(12, "0");
}

/** The code as it is shown and read: "4829 1305 7612". */
export function formatSetupCode(digits: string): string {
  return `${digits.slice(0, 4)} ${digits.slice(4, 8)} ${digits.slice(8, 12)}`;
}

/** The 12 digits of what someone typed: spaces and dashes don't count; anything else is no code. */
export function readSetupCode(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 40) return null;
  const digits = input.replace(/[\s-]/g, "");
  return /^\d{12}$/.test(digits) ? digits : null;
}

/** What is stored for a code: HMAC-SHA-256 of its digits, keyed with JWT_SECRET. */
export function setupCodeHash(digits: string): string {
  const key = process.env.JWT_SECRET;
  if (!key) throw new Error("JWT_SECRET is not set");
  return createHmac("sha256", key).update(`athion-setup-code:${digits}`).digest("hex");
}

export const sha256Hex = (value: string) => createHash("sha256").update(value).digest("hex");

/** A SHA-256 as 64 lowercase hex digits, the form apps send their tokens' hashes in. */
export const isHexDigest = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);

/** An app's raw first-password token: 64 lowercase hex digits. */
export const isFirstPasswordToken = isHexDigest;

export type Member = { id: string; email: string; name: string; username: string | null; hasPassword: boolean };

/** Why a code didn't work. "busy": too many failed tries this hour, from anywhere. */
export type CodeRefusal = "invalid" | "used" | "expired" | "revoked" | "busy";

export const REFUSALS: Readonly<Record<CodeRefusal, { status: number; error: string }>> = {
  invalid: { status: 404, error: "That code isn't right. Check it and try again." },
  used: { status: 410, error: "That code was already used. Ask for a new one." },
  expired: { status: 410, error: "That code has expired. Ask for a new one." },
  revoked: { status: 410, error: "That code no longer works. Ask for a new one." },
  busy: { status: 429, error: "Too many tries. Try again later." },
};

/** Whether codes are refused for now, and for how long: the hour's failed tries are used up. */
export function codesHeldOff(): { held: boolean; retryAfterMs: number } {
  const { reached, retryAfterMs } = rateLimitReached(FAILURES, FAILED_TRIES_PER_HOUR);
  return { held: reached, retryAfterMs };
}

const refused = (reason: CodeRefusal) => {
  if (reason !== "busy") countRateLimit(FAILURES, HOUR_MS);
  return { ok: false as const, reason };
};

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Conn = typeof db | Tx;

/** How a member is named: display name, else username, else the start of the email. */
export const nameOf = (u: { displayName: string | null; username: string | null; email: string }) =>
  u.displayName || u.username || u.email.split("@")[0];

async function memberById(conn: Conn, id: string): Promise<Member | null> {
  const [u] = await conn
    .select({
      id: users.id,
      email: users.email,
      username: users.username,
      displayName: users.displayName,
      passwordHash: users.passwordHash,
      fluxAuthKeyHash: users.fluxAuthKeyHash,
    })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);
  return u ? { id: u.id, email: u.email, username: u.username, name: nameOf(u), hasPassword: !!(u.passwordHash || u.fluxAuthKeyHash) } : null;
}

/** An account with no password of either kind: neither a bcrypt hash from before nor verifiers. */
const noPassword = () => and(isNull(users.passwordHash), isNull(users.fluxAuthKeyHash));

/**
 * Why the code with this hash can't be used: it was used, revoked or has expired, or there is none
 * (`owner`: none of that account's, so another account's code is no code at all).
 */
async function why(conn: Conn, hash: string, owner?: SQL): Promise<CodeRefusal> {
  const [row] = await conn
    .select({ usedAt: setupCodes.usedAt, revokedAt: setupCodes.revokedAt })
    .from(setupCodes)
    .where(and(eq(setupCodes.codeHash, hash), owner))
    .limit(1);
  if (!row) return "invalid";
  if (row.usedAt) return "used";
  if (row.revokedAt) return "revoked";
  return "expired";
}

const open = (hash: string, now: Date) =>
  and(eq(setupCodes.codeHash, hash), isNull(setupCodes.usedAt), isNull(setupCodes.revokedAt), gt(setupCodes.expiresAt, now));

/** The codes of the account with `email` (normalized), and no one else's. */
const codesOf = (conn: Conn, email: string) =>
  inArray(setupCodes.userId, conn.select({ id: users.id }).from(users).where(eq(users.email, email)));

/** Whose a code is, without spending it (the door asks before it asks for a password). */
export async function checkSetupCode(input: unknown): Promise<{ ok: true; member: Member } | { ok: false; reason: CodeRefusal }> {
  if (codesHeldOff().held) return refused("busy");
  const digits = readSetupCode(input);
  if (!digits) return refused("invalid");
  const hash = setupCodeHash(digits);
  const [row] = await db.select({ userId: setupCodes.userId }).from(setupCodes).where(open(hash, new Date())).limit(1);
  if (!row) return refused(await why(db, hash));
  const member = await memberById(db, row.userId);
  return member ? { ok: true, member } : refused("invalid");
}

export type Redeemed = { ok: true; member: Member; keptPasswordToken: boolean } | { ok: false; reason: CodeRefusal };

/**
 * Spends a code where it was typed, in one transaction with what comes with it:
 * - "flux": Flux's server redeemed it (with its app secret). `passwordTokenHash` is the commitment
 *   (hex SHA-256 of the credential the app keeps), with which the member chooses their first
 *   password later; it is kept only if the
 *   account has no password yet.
 * - "web": athion.me's door. `credentials` are the password the member just chose (its salt,
 *   parameters and authKey; Athion never has the password). They replace any password the account
 *   had (a new code from the owner is how a forgotten password is replaced), and then, as a reset
 *   by email does, the DM vault goes and its epoch moves on: it was sealed with the old password.
 *
 * `forEmail` (normalized): only a code of that account's is spent. Flux's server names the account
 * its session is for when a member already signed in to Flux redeems a code there, to choose the
 * first password with it (members who joined in Flux before passwords hold no commitment). Another
 * account's code is refused as a wrong one ("invalid", which counts as a failed try) and left as
 * it was; nobody is signed in by it.
 */
export async function redeemSetupCode(
  input: unknown,
  via: "flux" | "web",
  extra: { passwordTokenHash?: string | null; credentials?: Credentials; forEmail?: string } = {},
): Promise<Redeemed> {
  if (codesHeldOff().held) return refused("busy");
  const digits = readSetupCode(input);
  if (!digits) return refused("invalid");
  const hash = setupCodeHash(digits);
  const password = extra.credentials ? await credentialColumns(extra.credentials) : null;

  const result = await db.transaction(async (tx): Promise<Redeemed> => {
    const now = new Date();
    const owner = extra.forEmail === undefined ? undefined : codesOf(tx, extra.forEmail);
    const [spent] = await tx
      .update(setupCodes)
      .set({ usedAt: now, usedVia: via })
      .where(and(open(hash, now), owner))
      .returning({ userId: setupCodes.userId });
    if (!spent) return { ok: false, reason: await why(tx, hash, owner) };
    const userId = spent.userId;

    let keptPasswordToken = false;
    if (password) {
      const before = await memberById(tx, userId);
      await tx
        .update(users)
        .set({ ...password, ...(before?.hasPassword ? vaultDropColumns() : endSessionsColumns()), updatedAt: now })
        .where(eq(users.id, userId));
    } else if (extra.passwordTokenHash) {
      const [none] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, userId), noPassword()))
        .limit(1);
      if (none) {
        const kept = await tx
          .insert(passwordResetTokens)
          .values({
            userId,
            tokenHash: extra.passwordTokenHash,
            purpose: "first-password",
            expiresAt: new Date(now.getTime() + FIRST_PASSWORD_TTL_MS),
          })
          .onConflictDoNothing()
          .returning({ id: passwordResetTokens.id });
        keptPasswordToken = kept.length > 0;
      }
    }

    await tx.insert(memberEvents).values({ userId, actorId: userId, kind: "used", detail: via });
    if (password) await tx.insert(memberEvents).values({ userId, actorId: userId, kind: "password", detail: via });
    const member = await memberById(tx, userId);
    return member ? { ok: true, member, keptPasswordToken } : { ok: false, reason: "invalid" };
  });
  return result.ok ? result : refused(result.reason);
}

/** Makes `userId` a code on `actorId`'s behalf, revoking any open one. Its digits are shown once. */
export async function issueSetupCode(conn: Conn, userId: string, actorId: string): Promise<{ code: string; expiresAt: Date }> {
  const now = new Date();
  await conn
    .update(setupCodes)
    .set({ revokedAt: now })
    .where(and(eq(setupCodes.userId, userId), isNull(setupCodes.usedAt), isNull(setupCodes.revokedAt)));
  const expiresAt = new Date(now.getTime() + SETUP_CODE_TTL_MS);
  // Two codes alike are one in a trillion; a second draw settles it.
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = newSetupCode();
    const made = await conn
      .insert(setupCodes)
      .values({ userId, codeHash: setupCodeHash(code), issuedBy: actorId, expiresAt })
      .onConflictDoNothing()
      .returning({ id: setupCodes.id });
    if (made.length > 0) {
      await conn.insert(memberEvents).values({ userId, actorId, kind: "code", detail: expiresAt.toISOString() });
      return { code, expiresAt };
    }
  }
  throw new Error("Couldn't make a setup code");
}

/** Stops `userId`'s open code, if any. Whether there was one. */
export async function revokeSetupCodes(userId: string, actorId: string): Promise<boolean> {
  const now = new Date();
  const revoked = await db
    .update(setupCodes)
    .set({ revokedAt: now })
    .where(and(eq(setupCodes.userId, userId), isNull(setupCodes.usedAt), isNull(setupCodes.revokedAt), gt(setupCodes.expiresAt, now)))
    .returning({ id: setupCodes.id });
  if (revoked.length === 0) return false;
  await db.insert(memberEvents).values({ userId, actorId, kind: "revoked" });
  return true;
}

export type NewMember = { name: string; username: string; email: string };

/** Adds a member with no password and makes their first code, as `actorId`. Throws on a taken email or username. */
export async function addMember(input: NewMember, actorId: string): Promise<{ member: Member; code: string; expiresAt: Date }> {
  return db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({ email: input.email, username: input.username, displayName: input.name, passwordHash: null, invitedBy: actorId })
      .returning({ id: users.id });
    await tx.insert(memberEvents).values({ userId: user.id, actorId, kind: "added", detail: input.email });
    const { code, expiresAt } = await issueSetupCode(tx, user.id, actorId);
    const member = await memberById(tx, user.id);
    return { member: member!, code, expiresAt };
  });
}

export type FirstPassword = { ok: true; member: Member } | { ok: false; reason: "invalid" | "has_password" };

const usableToken = (tokenHash: string, now: Date) =>
  and(
    eq(passwordResetTokens.tokenHash, tokenHash),
    eq(passwordResetTokens.purpose, "first-password"),
    isNull(passwordResetTokens.usedAt),
    gt(passwordResetTokens.expiresAt, now),
  );

/** Whose a first-password token is, if it can still choose their password. */
export async function firstPasswordState(tokenHash: string): Promise<FirstPassword> {
  const [row] = await db
    .select({ userId: passwordResetTokens.userId })
    .from(passwordResetTokens)
    .where(usableToken(tokenHash, new Date()))
    .limit(1);
  const member = row ? await memberById(db, row.userId) : null;
  if (!member) return { ok: false, reason: "invalid" };
  return member.hasPassword ? { ok: false, reason: "has_password" } : { ok: true, member };
}

/**
 * Chooses the first password of the commitment's member: once, and only while the account has
 * none. `commitment` is hex SHA-256 of the credential presented (the caller hashes it);
 * `credentials` are the new password's salt, parameters and verifiers' digests (Athion never has
 * the password). The commitment is always one Flux registered, whether athion.me's page or Flux's
 * server presents the credential, so the activity says "from Flux" either way. `forEmail`: it works
 * only if it is that account's (Flux's server names the account its session is for); otherwise it
 * is left as it was and the answer is "invalid". Used, the commitment is deleted.
 */
export async function chooseFirstPassword(commitment: string, credentials: Credentials, forEmail?: string): Promise<FirstPassword> {
  const password = await credentialColumns(credentials);
  return db.transaction(async (tx): Promise<FirstPassword> => {
    const now = new Date();
    const owner =
      forEmail === undefined
        ? undefined
        : inArray(passwordResetTokens.userId, tx.select({ id: users.id }).from(users).where(eq(users.email, forEmail)));
    const [token] = await tx
      .delete(passwordResetTokens)
      .where(and(usableToken(commitment, now), owner))
      .returning({ userId: passwordResetTokens.userId });
    if (!token) return { ok: false, reason: "invalid" };
    // The commitment is gone either way: an account that has a password never takes one from it.
    const [set] = await tx
      .update(users)
      .set({ ...password, ...endSessionsColumns(), updatedAt: now })
      .where(and(eq(users.id, token.userId), noPassword()))
      .returning({ id: users.id });
    if (!set) return { ok: false, reason: "has_password" };
    await tx.insert(memberEvents).values({ userId: token.userId, actorId: token.userId, kind: "password", detail: "flux" });
    const member = await memberById(tx, token.userId);
    return member ? { ok: true, member } : { ok: false, reason: "invalid" };
  });
}

export type MemberEvent = {
  id: number;
  kind: string;
  detail: string | null;
  createdAt: Date;
  member: string | null;
  actor: string | null;
  selfDone: boolean;
};

/** The Accounts page's activity, newest first. */
export async function recentEvents(limit = 50): Promise<MemberEvent[]> {
  const subject = alias(users, "subject");
  const actor = alias(users, "actor");
  const rows = await db
    .select({
      id: memberEvents.id,
      kind: memberEvents.kind,
      detail: memberEvents.detail,
      createdAt: memberEvents.createdAt,
      userId: memberEvents.userId,
      actorId: memberEvents.actorId,
      member: sql<string | null>`coalesce(${subject.displayName}, ${subject.username}, ${subject.email})`,
      actor: sql<string | null>`coalesce(${actor.displayName}, ${actor.username}, ${actor.email})`,
    })
    .from(memberEvents)
    .leftJoin(subject, eq(subject.id, memberEvents.userId))
    .leftJoin(actor, eq(actor.id, memberEvents.actorId))
    .orderBy(desc(memberEvents.id))
    .limit(limit);
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    detail: r.detail,
    createdAt: r.createdAt,
    member: r.member,
    actor: r.actor,
    selfDone: r.userId !== null && r.userId === r.actorId,
  }));
}

export type CodeState = { state: "open" | "used" | "expired"; at: Date; via: string | null };

/** Each member's latest code that wasn't revoked: open (until when), used (when, where) or expired. */
export async function codeStates(): Promise<Map<string, CodeState>> {
  const rows = await db
    .select({ userId: setupCodes.userId, expiresAt: setupCodes.expiresAt, usedAt: setupCodes.usedAt, usedVia: setupCodes.usedVia })
    .from(setupCodes)
    .where(isNull(setupCodes.revokedAt))
    .orderBy(desc(setupCodes.createdAt));
  const now = Date.now();
  const states = new Map<string, CodeState>();
  for (const r of rows) {
    if (states.has(r.userId)) continue;
    if (r.usedAt) states.set(r.userId, { state: "used", at: r.usedAt, via: r.usedVia });
    else states.set(r.userId, { state: r.expiresAt.getTime() > now ? "open" : "expired", at: r.expiresAt, via: null });
  }
  return states;
}
