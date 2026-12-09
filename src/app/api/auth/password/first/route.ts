import { NextResponse } from "next/server";
import { readCredentials } from "@/lib/auth/accounts";
import { signToken } from "@/lib/auth/jwt";
import { setSessionCookie } from "@/lib/auth/session";
import { fromThisSite } from "@/lib/ide-auth";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { chooseFirstPassword, isFirstPasswordToken, sha256Hex } from "@/lib/setup-codes";
import { FIRST_PASSWORD_REFUSALS, firstPasswordLimit } from "./refusals";

/**
 * POST { token, salt, kdf, authKey, fluxKeyHash }: a member who joined with a setup code chooses
 * their first password with the credential their app holds (hex SHA-256 of the token it keeps; it
 * opens athion.me with the credential in the address's fragment). Athion holds only the
 * commitment, hex SHA-256 of the credential. The page checked the password rules and derived the
 * webKey (`authKey`) and the fluxKey's hash with a fresh salt; Athion never receives the password.
 * Works once, only while the account has no password; the commitment is then deleted. Signs the browser
 * in, so the page that asked can go on as for any signed-in member (the confirm page then checks
 * this password the usual way).
 * `{ ok, account: { name, email } }`, or `{ error, reason }`: "invalid" (410), "has_password" (409).
 */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const limit = checkRateLimit(`first-password:ip:${clientIp(request)}`, firstPasswordLimit.tries, firstPasswordLimit.windowMs);
  if (!limit.ok) return NextResponse.json({ error: "Too many tries. Try again later.", reason: "busy" }, { status: 429 });

  const body = await request.json().catch(() => null);
  if (!isFirstPasswordToken(body?.token)) return NextResponse.json(FIRST_PASSWORD_REFUSALS.invalid.body, { status: 410 });
  const creds = readCredentials(body, "web");
  if (!creds.ok) {
    return NextResponse.json({ error: "Reload the page and choose your password again.", reason: "password", detail: creds.error }, { status: 400 });
  }

  const result = await chooseFirstPassword(sha256Hex(body.token), creds.credentials);
  if (!result.ok) {
    const { status, body: reply } = FIRST_PASSWORD_REFUSALS[result.reason];
    return NextResponse.json(reply, { status });
  }
  await setSessionCookie(await signToken(result.member.id));
  return NextResponse.json({ ok: true, account: { name: result.member.name, email: result.member.email } });
}
