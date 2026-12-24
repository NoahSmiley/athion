import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";
import { contentSecurityPolicy, newNonce } from "@/lib/csp";
import { hasOldPassword, sessionIsCurrent } from "@/lib/auth/session-generation";

const secret = new TextEncoder().encode(process.env.JWT_SECRET!);

// athion.me is invite only. Visitors who aren't signed in get the door: "/"
// shows the landing page, and every other page sends them to sign in and back.
// Only these pages are open: the door itself, the policies, the status page,
// Noah's Christmas list for family (and its watcher, which checks its own secret), Quinn's Routebook, the two sign-in handoffs (TV
// activation, app sign-in) that check the session themselves, and Flux's download links, which only redirect to
// installers already public under /dl and are of no use without an account; a member holding a setup code gets
// Flux from the door before they have a password.
const PUBLIC_PATHS = new Set<string>([
  "/",
  "/welcome",
  "/login",
  "/signup",
  "/privacy",
  "/terms",
  "/reset-password",
  "/status",
  "/activate",
  "/christmas",
  "/routebook",
]);

const PUBLIC_PREFIXES = [
  "/_next/",
  "/api/auth/",
  "/api/infra/status",
  "/api/health",
  "/api/prime/",
  "/api/christmas/",
  "/fonts/",
  "/favicon",
  "/robots",
  "/auth/",
  "/download/flux/",
];
const REDIRECT_HOSTS = new Set(["prime.athion.me", "labs.athion.me"]);

function isPublic(pathname: string): boolean {
  if (PUBLIC_PATHS.has(pathname)) return true;
  return PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));
}

export async function proxy(request: NextRequest) {
  const token = request.cookies.get("auth_token")?.value;
  let isAuthenticated = false;
  let userId: string | null = null;

  if (token) {
    try {
      const { payload } = await jwtVerify(token, secret);
      // A session made before the user's latest password change or reset is no session
      // (lib/auth/session.ts); tokens from before generations count as generation 0.
      const gen = typeof payload.gen === "number" ? payload.gen : 0;
      isAuthenticated = typeof payload.sub === "string" && (await sessionIsCurrent(payload.sub, gen));
      if (isAuthenticated) userId = payload.sub as string;
    } catch {
      // Invalid or expired token, or the database couldn't say: not signed in.
    }
  }

  const { pathname } = request.nextUrl;

  // API routes: never redirect to HTML pages. Return JSON 401 if unauthenticated
  // and the path isn't in the public API allowlist.
  if (pathname.startsWith("/api/") && !isAuthenticated && !isPublic(pathname)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isAuthenticated && pathname === "/") {
    const url = request.nextUrl.clone();
    url.pathname = "/welcome";
    return withCsp(request, (init) => NextResponse.rewrite(url, init));
  }

  if (!isAuthenticated && !pathname.startsWith("/api/") && !isPublic(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("redirect", pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }

  // Redirect logged-in users away from auth pages, but for a member whose account is still from
  // before Athion stopped receiving passwords: /login is where they sign in once more, with the same
  // password, to move it over (older Flux apps and the app-confirm page send them there).
  const movesOver = isAuthenticated && pathname === "/login" && userId !== null && (await hasOldPassword(userId).catch(() => false));
  if (isAuthenticated && !movesOver && (pathname === "/login" || pathname === "/signup")) {
    const redirectParam = request.nextUrl.searchParams.get("redirect");
    if (redirectParam) {
      try {
        const redirectUrl = new URL(redirectParam);
        if (redirectUrl.protocol === "https:" && REDIRECT_HOSTS.has(redirectUrl.hostname)) {
          return NextResponse.redirect(redirectUrl);
        }
      } catch {
        if (redirectParam.startsWith("/") && !redirectParam.startsWith("//")) {
          const url = request.nextUrl.clone();
          url.pathname = redirectParam;
          url.searchParams.delete("redirect");
          return NextResponse.redirect(url);
        }
      }
    }
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  if (pathname.startsWith("/api/")) return NextResponse.next();
  // The Routebook is one HTML file with its own, stricter policy (src/app/routebook/route.ts).
  if (pathname === "/routebook") return NextResponse.next();
  return withCsp(request, (init) => NextResponse.next(init));
}

/**
 * Every page gets a nonce-based Content-Security-Policy (lib/csp.ts). The nonce goes to the page's
 * render in the request's own CSP header, where Next.js finds it and puts it on every script it
 * writes; the browser gets the same policy on the response.
 */
function withCsp(request: NextRequest, respond: (init: { request: { headers: Headers } }) => NextResponse): NextResponse {
  const policy = contentSecurityPolicy(newNonce());
  const headers = new Headers(request.headers);
  headers.set("content-security-policy", policy);
  const response = respond({ request: { headers } });
  response.headers.set("content-security-policy", policy);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\..*).*)"],
};
