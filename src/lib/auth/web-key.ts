import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gt, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { passwordResetTokens, users } from "@/lib/db/schema";
import { findAccountById, stateOf, type Account } from "./accounts";
import { digestOfKey, verifierFromKey } from "./auth-key";
import { readKeyHash, toB64u } from "./kdf";

// Finishing a password set through Flux on athion.me (docs/PASSWORD_VAULT.md, "athion.me's key
// after a password set in Flux"). Flux's routes set only the flux verifier: Flux's server relays
// members' fluxKeys and holds the app secret, so nothing it relays may choose the key athion.me
// signs in with. The member's next sign-in on athion.me proves the password with the fluxKey and
// gets an email: a one-use link, 30 minutes, bound to SHA-256 of the webKey the page derived.
// Opening it, the member types the password once more; only if it derives that same webKey does
// Athion set the web verifier and sign the browser in. Flux's server has neither the mailbox nor
// the password, so it can't finish this, nor have the member finish it with a webKey of its own.

export const WEB_KEY_LINK_TTL_MS = 30 * 60 * 1000;

const tokenHashOf = (token: string) => createHash("sha256").update(token).digest("hex");
const isLinkToken = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);

const usable = (tokenHash: string, now: Date) =>
  and(
    eq(passwordResetTokens.tokenHash, tokenHash),
    eq(passwordResetTokens.purpose, "web-key"),
    isNull(passwordResetTokens.usedAt),
    gt(passwordResetTokens.expiresAt, now),
  );

/** Makes the link for `account` (keyed, its web verifier empty), bound to `webKey`; any earlier one goes. The token, to email. */
export async function issueWebKeyLink(account: Account, webKey: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const keyHash = toB64u(digestOfKey(webKey));
  await db.transaction(async (tx) => {
    await tx.delete(passwordResetTokens).where(and(eq(passwordResetTokens.userId, account.id), eq(passwordResetTokens.purpose, "web-key")));
    await tx.insert(passwordResetTokens).values({
      userId: account.id,
      tokenHash: tokenHashOf(token),
      purpose: "web-key",
      keyHash,
      kdfSalt: account.kdfSalt!,
      expiresAt: new Date(Date.now() + WEB_KEY_LINK_TTL_MS),
    });
  });
  return token;
}

/**
 * The owner's fallback when the email doesn't arrive (scripts/web-key-link.ts, run with shell
 * access on the server): a new token for the account's latest link that can still be used, valid
 * 30 minutes from now, so the link can be handed over another way; and when that link was asked
 * for. Everything else about the link stays: it is bound to the webKey and salt of the sign-in that
 * asked for it, and its page asks for the password that derives that webKey. That sign-in could
 * have been made by anyone with the fluxKey (Flux's server sees it), with a webKey of their own, so
 * the link may go only to the member, right after they say they just signed in. Null when no link
 * is waiting (the member signs in on athion.me first, which makes one).
 */
export async function reissueWebKeyLink(account: Account): Promise<{ token: string; askedAt: Date } | null> {
  const now = new Date();
  const [row] = await db
    .select({ id: passwordResetTokens.id, createdAt: passwordResetTokens.createdAt })
    .from(passwordResetTokens)
    .where(
      and(
        eq(passwordResetTokens.userId, account.id),
        eq(passwordResetTokens.purpose, "web-key"),
        eq(passwordResetTokens.kdfSalt, account.kdfSalt ?? ""),
        isNull(passwordResetTokens.usedAt),
        gt(passwordResetTokens.expiresAt, now),
      ),
    )
    .orderBy(desc(passwordResetTokens.createdAt))
    .limit(1);
  if (!row) return null;
  const token = randomBytes(32).toString("base64url");
  await db
    .update(passwordResetTokens)
    .set({ tokenHash: tokenHashOf(token), expiresAt: new Date(now.getTime() + WEB_KEY_LINK_TTL_MS) })
    .where(eq(passwordResetTokens.id, row.id));
  return { token, askedAt: row.createdAt };
}

type Link = { id: string; account: Account; keyHash: string; kdfSalt: string };

/** Whose a link is, while it can still be used: unexpired, unused, and no password set since it was made. */
export async function webKeyLink(token: unknown): Promise<Link | null> {
  if (!isLinkToken(token)) return null;
  const [row] = await db
    .select({ id: passwordResetTokens.id, userId: passwordResetTokens.userId, keyHash: passwordResetTokens.keyHash, kdfSalt: passwordResetTokens.kdfSalt })
    .from(passwordResetTokens)
    .where(usable(tokenHashOf(token), new Date()))
    .limit(1);
  if (!row?.keyHash || !row.kdfSalt) return null;
  const account = await findAccountById(row.userId);
  if (!account || stateOf(account) !== "keyed" || account.kdfSalt !== row.kdfSalt) return null;
  return { id: row.id, account, keyHash: row.keyHash, kdfSalt: row.kdfSalt };
}

export type WebKeyResult = { ok: true; account: Account } | { ok: false; reason: "gone" | "mismatch" };

/**
 * Finishes the link with the webKey the page derived from the password typed on it: only the
 * webKey the link was asked for with. Then the web verifier is set from it, the link is spent and
 * the account is the answer (the route signs the browser in). "mismatch": another password's
 * webKey (the link stays, for the right one); "gone": no usable link.
 */
export async function completeWebKey(link: Link, webKey: string): Promise<WebKeyResult> {
  const bound = readKeyHash(link.keyHash);
  const sent = digestOfKey(webKey);
  if (!bound || !timingSafeEqual(bound, sent)) return { ok: false, reason: "mismatch" };
  const verifier = await verifierFromKey(webKey);
  const done = await db.transaction(async (tx) => {
    const now = new Date();
    const [spent] = await tx
      .delete(passwordResetTokens)
      .where(and(eq(passwordResetTokens.id, link.id), eq(passwordResetTokens.purpose, "web-key"), isNull(passwordResetTokens.usedAt), gt(passwordResetTokens.expiresAt, now)))
      .returning({ id: passwordResetTokens.id });
    if (!spent) return false;
    const [set] = await tx
      .update(users)
      .set({ webAuthKeyHash: verifier, updatedAt: now })
      .where(and(eq(users.id, link.account.id), eq(users.kdfSalt, link.kdfSalt), isNotNull(users.fluxAuthKeyHash)))
      .returning({ id: users.id });
    return !!set;
  });
  if (!done) return { ok: false, reason: "gone" };
  return { ok: true, account: (await findAccountById(link.account.id))! };
}
