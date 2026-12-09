// Review 8 PoCs (scratch copy only). Run: node --test src/lib/review8-ratelimit.test.ts
//
// Round 9 changed the rule R8-3 checked (CONTRACT-R9.md, review 9's R9-2): the account's shared 25
// no longer refuses checks by itself, since that let anyone who knows an email hold off the owner's
// own computers (review9-ratelimit.test.ts, R9-4). While it is full, an address that already
// guessed wrong on the account waits and a fresh one gets one check, under a cap (100 in round 9,
// 50 since round 10). R8-3 now asserts that rule, which is what still stops minted sessions from
// bringing budgets of their own: sessions add nothing, addresses add one each, and the cap bounds
// the total. The wrong guesses are recorded with their address, as the routes record them, so the
// per-address rule can apply.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ACCOUNT_FAILURES, OTHERS_CAP, checkAppPasswordAttempt, recordAppPasswordFailure } from "./rate-limit.ts";

/** A check through Flux's server as shared.ts callerFor makes it, then the wrong key recorded (with its address, as the routes do). */
function wrongGuess(app: string, email: string, address: string, session: string | null): boolean {
  const limit = checkAppPasswordAttempt(app, email, address, session);
  if (!limit.ok) return false;
  recordAppPasswordFailure(app, email, session, false, false, null, address);
  return true;
}

test("R7-3 as it should read now: a stolen computer's wrong confirms, recorded, don't hold off the owner's session", () => {
  const app = "flux-r7";
  const email = "alice@example.test";
  for (let i = 0; i < 25; i++) wrongGuess(app, email, "203.0.113.7", "thief-session".padEnd(43, "x"));
  assert.equal(checkAppPasswordAttempt(app, email, "198.51.100.20", "owner-session".padEnd(43, "y")).ok, true);
});

test("R8-3. Flux sessions minted for one account bring no failures of their own: past the account's 25, each address gets one more, under a cap of 50", () => {
  // Someone with Alice's athion.me browser session (the stolen laptop's browser) approves Flux
  // sign-in codes (ide-login) and gets a Flux session for each, each claiming a fresh computer id
  // (touch_device takes any unused id), so Flux's approval budgets give each its own 6 a minute.
  const app = "flux-r8-3";
  const email = "alice@example.test";
  const perAddress = new Map<string, number>();
  let accepted = 0;
  for (let s = 0; s < 45; s++) {
    const session = `minted-${s}`.padEnd(43, "s");
    const address = `203.0.113.${s}`;
    for (let i = 0; i < 10; i++) {
      if (!wrongGuess(app, email, address, session)) continue;
      accepted++;
      perAddress.set(address, (perAddress.get(address) ?? 0) + 1);
    }
  }
  // The first 25 fill the shared bucket (10 + 10 + 5, from the first three addresses); after that
  // each next address got exactly one wrong key, and none of the first three another, until the
  // others' cap of 50 held every address off: 25 addresses after the 25, the other 17 none.
  assert.equal(accepted, OTHERS_CAP, `${accepted} wrong passwords for one account were checked in one 15-minute window`);
  assert.equal(OTHERS_CAP, ACCOUNT_FAILURES + 25);
  assert.deepEqual([perAddress.get("203.0.113.0"), perAddress.get("203.0.113.1"), perAddress.get("203.0.113.2")], [10, 10, 5]);
  for (let s = 3; s < 28; s++) assert.equal(perAddress.get(`203.0.113.${s}`), 1, `address ${s}`);
  for (let s = 28; s < 45; s++) assert.equal(perAddress.get(`203.0.113.${s}`), undefined, `address ${s}, past the cap`);

  // The same 45 sessions minted on one stolen laptop, one address: no more than the address's 10.
  const laptop = `${email}.laptop`;
  let fromLaptop = 0;
  for (let s = 0; s < 45; s++) for (let i = 0; i < 10; i++) if (wrongGuess(app, laptop, "198.18.0.1", `laptop-${s}`.padEnd(43, "l"))) fromLaptop++;
  assert.ok(fromLaptop <= 10, `${fromLaptop} from one address`);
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
