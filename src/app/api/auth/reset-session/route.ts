import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth/session";

// A session cookie whose account is gone: clear it and go back to the door,
// so the visitor can sign in again instead of bouncing between pages.
export async function GET(request: Request) {
  await clearSessionCookie();
  return NextResponse.redirect(new URL("/", request.url));
}
