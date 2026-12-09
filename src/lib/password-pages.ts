/**
 * The pages where a password is typed (signed out, "/" is /welcome). They get a strict
 * Content-Security-Policy (lib/csp.ts, set by src/proxy.ts), so the app reaches them with a full
 * page load rather than a client-side navigation, which would keep the policy of the page before.
 */
export const PASSWORD_PAGES: ReadonlySet<string> = new Set([
  "/welcome",
  "/login",
  "/signup",
  "/reset-password",
  "/settings",
  "/auth/password",
  "/auth/ide-login",
]);
