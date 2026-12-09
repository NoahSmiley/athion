// Review 9 PoC (scratch copy only). Run: node --test src/lib/review9-ratelimit.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkAppPasswordAttempt, recordAppPasswordFailure } from "./rate-limit.ts";

function wrongGuess(app: string, email: string, address: string, session: string | null, sealed = false): boolean {
  const limit = checkAppPasswordAttempt(app, email, address, session, sealed);
  if (!limit.ok) return false;
  recordAppPasswordFailure(app, email, session, sealed);
  return true;
}

test("R9-4. wrong Flux sign-ins from three addresses, by anyone who knows the email, hold off every unsealed computer of the owner", () => {
  const app = "flux-r9";
  const email = "alice@example.test";
  // No session needed: POST /api/auth/password/login on Flux with Alice's email, 10 per address.
  for (let i = 0; i < 25; i++) wrongGuess(app, email, `203.0.113.${Math.floor(i / 10)}`, null);
  // Sealed computers keep their own budget: the owner's removal from her Mac still goes.
  assert.equal(checkAppPasswordAttempt(app, email, "198.51.100.20", "mac-session".padEnd(43, "m"), true).ok, true);
  // But her new laptop (signed in, not yet sealed: entering the password to unlock, setting up,
  // starting over) is held off for the window, as is signing in at all.
  const newLaptop = checkAppPasswordAttempt(app, email, "198.51.100.21", "new-laptop".padEnd(43, "n"), false);
  assert.equal(newLaptop.ok, true, `the owner's new computer can't confirm its password for ${Math.round(newLaptop.retryAfterMs / 60000)} minutes`);
});
