import { NextResponse } from "next/server";
import { and, eq, gt, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { ideAuthCodes } from "@/lib/db/schema";
import { getCurrentUser } from "@/lib/auth/roles";
import { checkKey, findAccount, findAccountById, needsWebKey, readLogin, stateOf } from "@/lib/auth/accounts";
import { isAuthKey } from "@/lib/auth/kdf";
import { REAUTH_MAX_ATTEMPTS, fromThisSite, isCode } from "@/lib/ide-auth";
import { checkPasswordAttempt, recordPasswordFailure } from "@/lib/rate-limit";

const reply = (body: Record<string, unknown>, status = 200, headers?: Record<string, string>) =>
  NextResponse.json(body, { status, headers });

const tooManyWrong = () =>
  reply(
    { error: "Too many wrong passwords, so this link no longer works. Start again from the app.", reason: "too_many_attempts" },
    410,
  );

/**
 * POST { code, authKey, email? }: confirms a re-auth code with the account's password, as the
 * webKey the page derived from it (with the salt POST /api/auth/prelogin gives), checked against
 * the web verifier; Athion never receives the password. This is the only way a re-auth code is
 * completed; approve refuses them. Signed in, the key is checked for the signed-in account and
 * `email` is ignored. Signed out, it is checked for the account with `email` (an email or a
 * username), so the person types their password once rather than signing in and then confirming.
 * Either way the browser's session is left as it was.
 *
 * An account from before answers 409 `{ reason: "upgrade" }` without using an attempt: the page
 * sends its member to athion.me's sign-in (shown even while signed in, src/proxy.ts), where signing
 * in with the same password moves the account over, then back here.
 *
 * Each check uses up one of the code's REAUTH_MAX_ATTEMPTS. The attempt is taken before the
 * key is compared, so parallel requests can't get more; when they're used up without a
 * match the code is dead. Checks also count against the address, and a wrong key against the
 * account, as signing in does.
 */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return reply({ error: "Forbidden" }, 403);

  const body = await request.json().catch(() => null);
  const code: unknown = body?.code;
  const authKey: unknown = body?.authKey;
  if (!isCode(code)) return reply({ error: "Invalid code" }, 400);
  if (!isAuthKey(authKey)) return reply({ error: "Reload the page and enter your password again." }, 400);

  const session = await getCurrentUser();
  const login = session ? session.email : readLogin(body?.email);
  if (!login) return reply({ error: "Enter your email and password." }, 400);

  const user = session ? await findAccountById(session.id) : await findAccount(login);
  const limit = checkPasswordAttempt(request, user?.email ?? login);
  if (!limit.ok) {
    return reply({ error: "Too many tries. Wait a few minutes and try again.", reason: "rate_limited" }, 429, {
      "Retry-After": String(Math.max(1, Math.ceil(limit.retryAfterMs / 1000))),
    });
  }

  // An account the owner added has no password until its member chooses one; a signed-in
  // member is told how to set one.
  if (session && user && stateOf(user) === "none") {
    return reply(
      {
        error: "Your account doesn't have a password yet. Set one with Forgot password, then start again from the app.",
        reason: "no_password",
      },
      409,
    );
  }
  // An account from before signs in on athion.me first, which moves it over with the same password.
  if (user && stateOf(user) === "legacy") {
    return reply(
      { error: "Athion is moving your account to its new sign-in. Sign in on athion.me first, then open this link again.", reason: "upgrade", upgrade: true },
      409,
    );
  }
  // A password last set through Flux: athion.me's key is finished by signing in there (by email).
  if (user && needsWebKey(user)) {
    return reply(
      { error: "You changed your password in Flux. Sign in on athion.me to finish, then open this link again.", reason: "finish_sign_in" },
      409,
    );
  }

  const [slot] = await db
    .update(ideAuthCodes)
    .set({ reauthAttempts: sql`${ideAuthCodes.reauthAttempts} + 1` })
    .where(
      and(
        eq(ideAuthCodes.code, code),
        isNotNull(ideAuthCodes.reauthAction),
        isNull(ideAuthCodes.userId),
        gt(ideAuthCodes.expiresAt, new Date()),
        lt(ideAuthCodes.reauthAttempts, REAUTH_MAX_ATTEMPTS),
      ),
    )
    .returning({ attempts: ideAuthCodes.reauthAttempts });
  if (!slot) return closed(code);

  const matches = (await checkKey(user, authKey, "web")).ok;
  if (!matches) recordPasswordFailure(user?.email ?? login);
  if (!matches || !user) {
    const attemptsLeft = REAUTH_MAX_ATTEMPTS - slot.attempts;
    if (attemptsLeft <= 0) return tooManyWrong();
    return reply(
      {
        error: session ? "That password isn't right." : "That email and password don't match.",
        reason: "wrong_password",
        attemptsLeft,
      },
      401,
    );
  }

  const completed = await db
    .update(ideAuthCodes)
    .set({ userId: user.id, reauthenticatedAt: new Date() })
    .where(
      and(
        eq(ideAuthCodes.code, code),
        isNotNull(ideAuthCodes.reauthAction),
        isNull(ideAuthCodes.userId),
        gt(ideAuthCodes.expiresAt, new Date()),
      ),
    )
    .returning({ id: ideAuthCodes.id });
  if (completed.length === 0) return closed(code);

  return reply({
    ok: true,
    account: { email: user.email, name: user.displayName || user.username || user.email.split("@")[0] },
  });
}

/** Why a code can't take a password check: not a re-auth code, dead, or expired/used. */
async function closed(code: string) {
  const [row] = await db
    .select({
      userId: ideAuthCodes.userId,
      expiresAt: ideAuthCodes.expiresAt,
      reauthAction: ideAuthCodes.reauthAction,
      reauthAttempts: ideAuthCodes.reauthAttempts,
    })
    .from(ideAuthCodes)
    .where(eq(ideAuthCodes.code, code))
    .limit(1);
  if (row && row.reauthAction === null) {
    return reply({ error: "This link doesn't ask for a password.", reason: "not_reauth" }, 400);
  }
  if (row && !row.userId && row.expiresAt > new Date() && row.reauthAttempts >= REAUTH_MAX_ATTEMPTS) {
    return tooManyWrong();
  }
  return reply({ error: "This link has expired or was already used. Start again from the app.", reason: "expired" }, 410);
}
