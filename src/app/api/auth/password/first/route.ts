import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth/password";
import { signToken } from "@/lib/auth/jwt";
import { setSessionCookie } from "@/lib/auth/session";
import { fromThisSite } from "@/lib/ide-auth";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { chooseFirstPassword, isFirstPasswordToken, sha256Hex } from "@/lib/setup-codes";
import { FIRST_PASSWORD_REFUSALS, firstPasswordLimit } from "./refusals";

/**
 * POST { token, password }: a member who joined with a setup code chooses their first password,
 * with the token their app kept (it opens athion.me with it in the address's fragment). Works once,
 * only while the account has no password. Signs the browser in, so the page that asked can go on
 * as for any signed-in member (the confirm page then checks this password the usual way).
 * `{ ok, account: { name, email } }`, or `{ error, reason }`: "invalid" (410), "has_password" (409).
 */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const limit = checkRateLimit(`first-password:ip:${clientIp(request)}`, firstPasswordLimit.tries, firstPasswordLimit.windowMs);
  if (!limit.ok) return NextResponse.json({ error: "Too many tries. Try again later.", reason: "busy" }, { status: 429 });

  const body = await request.json().catch(() => null);
  const password: unknown = body?.password;
  if (!isFirstPasswordToken(body?.token)) return NextResponse.json(FIRST_PASSWORD_REFUSALS.invalid.body, { status: 410 });
  if (typeof password !== "string" || password.length < 8) {
    return NextResponse.json({ error: "Choose a password of at least 8 characters.", reason: "password" }, { status: 400 });
  }

  const result = await chooseFirstPassword(sha256Hex(body.token), await hashPassword(password));
  if (!result.ok) {
    const { status, body: reply } = FIRST_PASSWORD_REFUSALS[result.reason];
    return NextResponse.json(reply, { status });
  }
  await setSessionCookie(await signToken(result.member.id));
  return NextResponse.json({ ok: true, account: { name: result.member.name, email: result.member.email } });
}
