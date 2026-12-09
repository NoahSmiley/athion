// Review 8 PoCs (scratch copy only). Run: node --test src/lib/review8-ratelimit.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { ACCOUNT_FAILURES, checkAppPasswordAttempt, recordAppPasswordFailure } from "./rate-limit.ts";

/** A check through Flux's server as shared.ts callerFor makes it, then the wrong key recorded. */
function wrongGuess(app: string, email: string, address: string, session: string | null): boolean {
  const limit = checkAppPasswordAttempt(app, email, address, session);
  if (!limit.ok) return false;
  recordAppPasswordFailure(app, email, session);
  return true;
}

test("R7-3 as it should read now: a stolen computer's wrong confirms, recorded, don't hold off the owner's session", () => {
  const app = "flux-r7";
  const email = "alice@example.test";
  for (let i = 0; i < 25; i++) wrongGuess(app, email, "203.0.113.7", "thief-session".padEnd(43, "x"));
  assert.equal(checkAppPasswordAttempt(app, email, "198.51.100.20", "owner-session".padEnd(43, "y")).ok, true);
});

test("R8-3. Flux sessions minted for one account each get their own failures: wrong passwords far past the account's 25", () => {
  // Someone with Alice's athion.me browser session (the stolen laptop's browser) approves Flux
  // sign-in codes (ide-login) and gets a Flux session for each, each claiming a fresh computer id
  // (touch_device takes any unused id), so Flux's approval budgets give each its own 6 a minute.
  // Athion counts wrong keys per (account, session), 10 each, and per address, 10 each.
  const app = "flux-r8-3";
  const email = "alice@example.test";
  let accepted = 0;
  for (let s = 0; s < 45; s++) {
    const session = `minted-${s}`.padEnd(43, "s");
    for (let i = 0; i < 10; i++) if (wrongGuess(app, email, `203.0.113.${s}`, session)) accepted++;
  }
  // Round 7 held every check of the account to 25 wrong keys a quarter hour.
  assert.ok(accepted <= ACCOUNT_FAILURES, `${accepted} wrong passwords for one account were checked in one 15-minute window`);
});

test("R8-4. one IPv6 /48 (65,536 /64s) fills Flux's password-check ceiling, and the owner's removal waits", () => {
  const app = "flux-r8-4";
  // Each /64 is its own address bucket (10 every 15 minutes); 600 of them make the minute's 600.
  for (let n = 0; n < 600; n++) {
    const address = `2001:db8:beef:${n.toString(16)}::1`;
    checkAppPasswordAttempt(app, `nobody-${n}@example.test`, address, null);
  }
  const owner = checkAppPasswordAttempt(app, "alice@example.test", "198.51.100.20", "owner-session".padEnd(43, "y"));
  assert.equal(owner.ok, true, "the owner's confirmation (removing the stolen computer) is refused by the app-wide ceiling");
});
