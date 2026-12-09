// Review 7 PoC (scratch copy only). Run: node --test src/lib/review7-ratelimit.test.ts
//
// Every Flux route that checks an authKey (login, confirm, vault, password) goes through
// accountFor (src/app/api/auth/flux/shared.ts), which calls checkAppPasswordAttempt("flux",
// account.email, clientAddress) BEFORE the key is checked. The per-account bucket (25 per 15
// minutes) is shared by every Flux request for that account, from any session or address, and
// a request refused by its address bucket still counts in the account bucket (combine() evaluates
// all three checkRateLimit calls).
//
// So a stolen computer that is still in the account (its Flux session works; Flux lets one
// computer confirm 6 times a minute, sso.rs approval_start_allowed) sends bogus confirms from its
// one address, and the owner's own computer, from another address, can no longer confirm the
// removal of the stolen computer: Athion answers 429 for the rest of the window, every window.
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkAppPasswordAttempt, checkPreloginAttempt } from "./rate-limit.ts";

test("R7-3. a stolen computer's bogus confirms from one address hold off the owner's confirmation of its removal", () => {
  const email = "alice@example.test";
  // Flux's budget for the stolen computer: 6 a minute, so these 25 take about four minutes.
  for (let i = 0; i < 25; i++) checkAppPasswordAttempt("flux", email, "203.0.113.7");
  // The owner, on her own computer at home, confirms "Remove Stolen laptop" with her password.
  const owner = checkAppPasswordAttempt("flux", email, "198.51.100.20");
  // The design (sso.rs, approval_start_allowed): "no other session, however many, holds off the
  // person's own computer, as when it removes the stolen one".
  assert.equal(owner.ok, true, `the owner's confirmation is refused for ${Math.round(owner.retryAfterMs / 60000)} more minutes`);
});

test("R7-3b. fifteen addresses at Flux's own per-address pace use up Flux's prelogin ceiling for everyone", () => {
  const request = new Request("https://athion.me/api/auth/flux/prelogin", { method: "POST" });
  // Flux lets each address ask 20 prelogins a minute (password.rs PRELOGINS_PER_MINUTE) and passes
  // each on with its clientAddress; Athion's app ceiling counts them even once the address's own
  // bucket (30 per 10 minutes) refuses them.
  for (let address = 0; address < 15; address++) {
    for (let i = 0; i < 20; i++) checkPreloginAttempt(request, { name: "flux", clientAddress: `198.18.0.${address}` });
  }
  // Every sign-in and every confirmation in Flux starts with a prelogin (stores/password.ts passwordKeys).
  const someoneElse = checkPreloginAttempt(request, { name: "flux", clientAddress: "192.0.2.44" });
  assert.equal(someoneElse.ok, true, "a member elsewhere can't get a salt, so can't sign in or confirm anything in Flux this minute");
});

test("R7-3c. Athion's login normalisation strips a leading U+FEFF; Flux's per-login key (Rust str::trim) does not", () => {
  // Rust: "\u{FEFF}alice@example.com".trim() keeps the U+FEFF ('\u{FEFF}'.is_whitespace() is false;
  // checked with rustc), so each number of leading U+FEFF is a new password-login:login:<hash> bucket
  // at Flux, while Athion (normalizeLogin: trim().toLowerCase()) finds the same account for each.
  assert.equal("﻿﻿Alice@Example.com ".trim().toLowerCase(), "alice@example.com");
});
