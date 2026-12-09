import { NextResponse } from "next/server";
import { readLogin } from "@/lib/auth/accounts";
import { hasAppSecret } from "@/lib/ide-auth";
import { REFUSALS, codesHeldOff, isHexDigest, redeemSetupCode } from "@/lib/setup-codes";

/**
 * POST { code, passwordToken?, email? } from Flux's server, with Flux's app secret as
 * `Authorization: Bearer <secret>`: a member typed their setup code into Flux. Spends it and
 * answers with whose it was, `{ email, displayName, username, passwordToken }`, so Flux signs them
 * in as Athion sign-in does. `passwordToken` is the commitment: hex SHA-256 of the credential the
 * app holds (itself hex SHA-256 of a token the app keeps). Athion keeps it, for 30 days, if the
 * account has no password, and answers whether it did. With the credential the app can later have
 * the member choose a password (lib/setup-codes.ts, chooseFirstPassword).
 *
 * `email`: a member already signed in to Flux redeems the code to choose their first password
 * (they joined before Flux kept a commitment), and Flux's server names the account its session is
 * for. Only that account's code is spent; another account's is refused as a wrong code (404
 * `invalid`) and left as it was. Flux signs nobody in from that answer.
 *
 * Refused: 401 without the secret; 400 for a malformed body; otherwise lib/setup-codes.ts's
 * REFUSALS, `{ error, reason }`, every one of which counts against the hour's failed tries.
 */
export async function POST(request: Request) {
  if (!hasAppSecret(request, "flux")) {
    return NextResponse.json(
      { error: "Only the app's own server can redeem a code." },
      { status: 401, headers: { "www-authenticate": "Bearer" } },
    );
  }
  const body = await request.json().catch(() => null);
  const passwordToken: unknown = body?.passwordToken ?? null;
  if (passwordToken !== null && !isHexDigest(passwordToken)) {
    return NextResponse.json({ error: "passwordToken must be a SHA-256 in hex." }, { status: 400 });
  }

  const email: unknown = body?.email ?? null;
  const forEmail = email === null ? undefined : readLogin(email);
  if (forEmail === null || (forEmail !== undefined && !forEmail.includes("@"))) {
    return NextResponse.json({ error: "email must be an email address." }, { status: 400 });
  }

  const result = await redeemSetupCode(body?.code, "flux", { passwordTokenHash: passwordToken, forEmail });
  if (!result.ok) {
    const { status, error } = REFUSALS[result.reason];
    const retry = result.reason === "busy" ? { "retry-after": String(Math.max(1, Math.ceil(codesHeldOff().retryAfterMs / 1000))) } : undefined;
    return NextResponse.json({ error, reason: result.reason }, { status, headers: retry });
  }
  const { member, keptPasswordToken } = result;
  return NextResponse.json({
    email: member.email,
    displayName: member.name,
    username: member.username,
    passwordToken: keptPasswordToken,
  });
}
