import { NextResponse } from "next/server";
import { hasAppSecret } from "@/lib/ide-auth";
import { firstPasswordState, isHexDigest } from "@/lib/setup-codes";

/**
 * POST { passwordToken } from Flux's server, with Flux's app secret: whether the first-password
 * commitment `passwordToken` (hex SHA-256 of the credential the app holds) can still choose its
 * member's password, `{ usable }`. Flux shows "Choose a password" only while it can, and the app
 * forgets a token that can't. Only the commitment travels here: the credential is presented only
 * when the password is chosen.
 */
export async function POST(request: Request) {
  if (!hasAppSecret(request, "flux")) {
    return NextResponse.json({ error: "Only the app's own server can ask this." }, { status: 401, headers: { "www-authenticate": "Bearer" } });
  }
  const body = await request.json().catch(() => null);
  if (!isHexDigest(body?.passwordToken)) {
    return NextResponse.json({ error: "passwordToken must be a SHA-256 in hex." }, { status: 400 });
  }
  const state = await firstPasswordState(body.passwordToken);
  return NextResponse.json({ usable: state.ok });
}
