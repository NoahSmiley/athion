// The password-check limits (docs/PASSWORD_VAULT.md, "Rate limits"): addresses by /64, failures
// only against accounts and sessions, ceilings that count only what an address let through.
//
//   node --import tsx --test src/lib/rate-limit.test.ts

import assert from "node:assert/strict";
import test from "node:test";
import {
  ACCOUNT_FAILURES,
  APP_PASSWORD_CHECKS_PER_MINUTE,
  APP_PRELOGINS_PER_MINUTE,
  KEYHOLDER_CAP,
  KEYHOLDER_FAILURES,
  OTHERS_CAP,
  addressBucket,
  checkAppFirstPasswordAttempt,
  checkAppPasswordAttempt,
  checkAppStatusAttempt,
  checkApproveAttempt,
  checkPasswordAttempt,
  checkPreloginAttempt,
  checkWebKeyEmailAttempt,
  clientIp,
  network48,
  recordAppPasswordFailure,
  recordPasswordFailure,
} from "./rate-limit";

let n = 0;
const unique = (what: string) => `${what}-${++n}-${Math.random().toString(36).slice(2, 8)}`;
const from = (address: string) => new Request("https://athion.me/api/auth/login", { method: "POST", headers: { "x-forwarded-for": address } });

test("an IPv6 address counts by its /64; an IPv4-mapped one as its IPv4 address; anything else as given", () => {
  for (const [address, bucket] of [
    ["2001:db8:85a3:8d3:1319:8a2e:370:7348", "2001:db8:85a3:8d3::/64"],
    ["2001:DB8:85A3:08D3:ffff:ffff:ffff:ffff", "2001:db8:85a3:8d3::/64"],
    ["2001:db8::1", "2001:db8:0:0::/64"],
    ["[2001:db8:0:1::42]", "2001:db8:0:1::/64"],
    ["fe80::1%en0", "fe80:0:0:0::/64"],
    ["::", "0:0:0:0::/64"],
    ["::ffff:192.0.2.7", "192.0.2.7"],
    ["::ffff:c000:207", "192.0.2.7"],
    ["192.0.2.7", "192.0.2.7"],
    [" 192.0.2.7 ", "192.0.2.7"],
    ["unknown", "unknown"],
    ["not:an:address", "not:an:address"],
  ]) {
    assert.equal(addressBucket(address), bucket, address);
  }
  // Two addresses of one /64 are one bucket; of two /64s, two.
  assert.equal(addressBucket("2001:db8:1:2:aaaa::1"), addressBucket("2001:db8:1:2:bbbb::2"));
  assert.notEqual(addressBucket("2001:db8:1:2::1"), addressBucket("2001:db8:1:3::1"));
  assert.equal(clientIp(from("2001:db8:1:2:aaaa::1, 10.0.0.1")), "2001:db8:1:2::/64");
});

test("athion.me: walking through a /64 doesn't get past the address's 10 checks", () => {
  const prefix = `2001:db8:${(++n).toString(16)}:7`;
  for (let i = 0; i < 10; i++) assert.equal(checkPasswordAttempt(from(`${prefix}::${i + 1}`), unique("a")).ok, true);
  assert.equal(checkPasswordAttempt(from(`${prefix}::ffff`), unique("a")).ok, false);
  assert.equal(checkPasswordAttempt(from(`2001:db8:${n.toString(16)}:8::1`), unique("a")).ok, true, "the next /64");
});

test("athion.me: only wrong keys count against an account; right ones, however many, never lock it", () => {
  const account = unique("acct");
  for (let i = 0; i < 100; i++) assert.equal(checkPasswordAttempt(from(unique("ip")), account).ok, true, `check ${i + 1} (each right)`);
  for (let i = 0; i < 25; i++) {
    assert.equal(checkPasswordAttempt(from(unique("ip")), account).ok, true);
    recordPasswordFailure(account);
  }
  const held = checkPasswordAttempt(from(unique("ip")), account);
  assert.equal(held.ok, false, "25 wrong keys: refused, from any address");
  assert.ok(held.retryAfterMs > 0);
});

test("Flux: a keyholder's wrong keys hold off only that keyholder: a stolen sealed computer waits, the owner's computer, a proven session and sign-in go on", () => {
  const email = `${unique("member")}@example.test`;
  const stolenDevice = "d".repeat(43);
  for (let i = 0; i < 10; i++) {
    const session = unique("stolen").padEnd(43, "s");
    assert.equal(checkAppPasswordAttempt("flux", email, unique("ip"), session, true, false, stolenDevice).ok, true);
    recordAppPasswordFailure("flux", email, session, true, false, stolenDevice);
  }
  // Every session minted on the stolen computer is the same computer.
  assert.equal(checkAppPasswordAttempt("flux", email, unique("ip"), unique("stolen").padEnd(43, "s"), true, false, stolenDevice).ok, false, "the stolen computer is held off, whatever session");
  assert.equal(checkAppPasswordAttempt("flux", email, unique("ip"), "o".repeat(43), true, false, "m".repeat(43)).ok, true, "the owner's sealed computer confirms");
  assert.equal(checkAppPasswordAttempt("flux", email, unique("ip"), "p".repeat(43), false, true).ok, true, "a session that proved the password confirms");
  assert.equal(checkAppPasswordAttempt("flux", email, unique("ip")).ok, true, "and sign-in still works");
});

test("Flux: the shared 25 never refuses on its own; while it is full an address that guessed wrong waits and a fresh one gets its check", () => {
  const email = `${unique("member")}@example.test`;
  const a = unique("a");
  const b = unique("b");
  const c = unique("c");
  for (const [address, n] of [[a, 10], [b, 10], [c, 5]] as const) {
    for (let i = 0; i < n; i++) {
      assert.equal(checkAppPasswordAttempt("flux", email, address).ok, true);
      recordAppPasswordFailure("flux", email, null, false, false, null, address);
    }
  }
  assert.equal(checkAppPasswordAttempt("flux", email, c).ok, false, "an address that already guessed wrong waits while the bucket is full");
  assert.equal(checkAppPasswordAttempt("flux", email, unique("fresh")).ok, true, "a fresh address gets its check: a correct key from it goes through");
  assert.equal(checkAppPasswordAttempt("flux", email, unique("fresh"), "x".repeat(43)).ok, true, "so does an unsealed, unproven session from a fresh address");
  assert.equal(checkAppPasswordAttempt("flux", email, c, "y".repeat(43), true).ok, true, "a keyholder never waits on the shared bucket");
  // athion.me counts apart from Flux.
  assert.equal(checkPasswordAttempt(from(unique("ip")), email).ok, true);
});

test("Flux: under attack, a /48 gets two wrong keys, however many /64s it walks through", () => {
  const email = `${unique("member")}@example.test`;
  for (let i = 0; i < 25; i++) {
    const address = unique("fill");
    checkAppPasswordAttempt("flux", email, address);
    recordAppPasswordFailure("flux", email, null, false, false, null, address);
  }
  const net = `2001:db8:${(0x7000 + n).toString(16)}`;
  let wrong = 0;
  for (let i = 0; i < 20; i++) {
    const address = `${net}:${i.toString(16)}::1`;
    if (!checkAppPasswordAttempt("flux", email, address).ok) continue;
    recordAppPasswordFailure("flux", email, null, false, false, null, address);
    wrong++;
  }
  assert.equal(wrong, 2);
  assert.equal(checkAppPasswordAttempt("flux", email, `2001:db8:${(0x7100 + n).toString(16)}:1::1`).ok, true, "another /48 still gets its check");
});

test("Flux: the others' cap holds the account at 100 wrong keys on that path, even from fresh addresses", () => {
  const email = `${unique("member")}@example.test`;
  let accepted = 0;
  for (let i = 0; i < 150; i++) {
    const address = unique("leaked-secret");
    if (!checkAppPasswordAttempt("flux", email, address).ok) continue;
    recordAppPasswordFailure("flux", email, null, false, false, null, address);
    accepted++;
  }
  assert.equal(accepted, OTHERS_CAP);
  assert.equal(checkAppPasswordAttempt("flux", email, unique("fresh")).ok, false);
  assert.equal(checkAppPasswordAttempt("flux", email, unique("fresh"), "k".repeat(43), false, true).ok, true, "a keyholder isn't held off by it");
});

test("Flux: keyholders get 10 each, by device when sealed, by session when proven, and 100 for the account together", () => {
  const email = `${unique("member")}@example.test`;
  let accepted = 0;
  for (let s = 0; s < 15; s++) {
    const session = unique("proven").padEnd(43, "p");
    for (let i = 0; i < 12; i++) {
      if (!checkAppPasswordAttempt("flux", email, unique("ip"), session, false, true).ok) continue;
      recordAppPasswordFailure("flux", email, session, false, true);
      accepted++;
    }
  }
  assert.equal(accepted, KEYHOLDER_CAP, "10 per proven session, never past the account's 100");
  assert.equal(checkAppPasswordAttempt("flux", email, unique("ip"), unique("fresh").padEnd(43, "f"), true, false, "z".repeat(43)).ok, false, "a fresh sealed computer waits too");
  assert.equal(checkAppPasswordAttempt("flux", email, unique("ip")).ok, true, "sign-in isn't held off by keyholders' failures");

  // A sealed computer without a device id counts by session.
  const other = `${unique("member")}@example.test`;
  for (let i = 0; i < 10; i++) recordAppPasswordFailure("flux", other, "q".repeat(43), true);
  assert.equal(checkAppPasswordAttempt("flux", other, unique("ip"), "q".repeat(43), true).ok, false);
  assert.equal(checkAppPasswordAttempt("flux", other, unique("ip"), "r".repeat(43), true).ok, true);
  assert.equal(KEYHOLDER_FAILURES, 10);
});

test("every Flux-wide ceiling gives one IPv6 /48 at most a tenth of itself; another /48 and IPv4 go on", () => {
  const req = new Request("https://athion.me/api/auth/flux/prelogin", { method: "POST" });
  const net = (n: number) => `2001:db8:${(0x9000 + n).toString(16)}`;
  const run = (n: number, i: number) => `${net(n)}:${i.toString(16)}::1`;
  const cases: [string, (address: string) => boolean, number][] = [
    ["password checks", (a) => checkAppPasswordAttempt(unique("ceil-app"), `${unique("m")}@example.test`, a).ok, APP_PASSWORD_CHECKS_PER_MINUTE],
    ["prelogin", (a) => checkPreloginAttempt(req, { name: "flux-48", clientAddress: a }).ok, APP_PRELOGINS_PER_MINUTE],
    ["vault-status", (a) => checkAppStatusAttempt("flux-48", `${unique("m")}@example.test`, a).ok, 600],
    ["first-password", (a) => checkAppFirstPasswordAttempt("flux-48", a).ok, 120],
  ];
  for (const [[name, ask, ceiling], n] of cases.map((c, i) => [c, i] as const)) {
    // A fresh app name per password-check ask would hide the ceiling; this one uses a fixed name.
    const fixed = name === "password checks" ? (a: string) => checkAppPasswordAttempt("flux-48", `${unique("m")}@example.test`, a).ok : ask;
    let passed = 0;
    for (let i = 0; i < ceiling / 10 + 50; i++) if (fixed(run(n, i))) passed++;
    assert.equal(passed, ceiling / 10, `${name}: one /48 gets a tenth`);
    assert.equal(fixed(run(n + 100, 0)), true, `${name}: another /48`);
    assert.equal(fixed(`198.51.${n}.${unique("v4").length}`), true, `${name}: IPv4 counts as before`);
  }
  assert.equal(network48("2001:db8:beef:1::7"), "2001:db8:beef::/48");
  assert.equal(network48("192.0.2.7"), null);
  assert.equal(network48("::ffff:192.0.2.7"), null);
});

test("ide/approve: 10 a hour per account and 30 per address", () => {
  const address = unique("ip");
  for (let i = 0; i < 10; i++) assert.equal(checkApproveAttempt(from(address), "acct-a").ok, true);
  assert.equal(checkApproveAttempt(from(unique("ip")), "acct-a").ok, false, "the account's 10");
  for (let i = 0; i < 20; i++) assert.equal(checkApproveAttempt(from(address), unique("acct")).ok, true);
  assert.equal(checkApproveAttempt(from(address), unique("acct")).ok, false, "the address's 30");
});

test("the finish-signing-in email: 3 an hour per account, 10 per address, as resets", () => {
  const account = unique("acct");
  for (let i = 0; i < 3; i++) assert.equal(checkWebKeyEmailAttempt(from(unique("ip")), account).ok, true);
  assert.equal(checkWebKeyEmailAttempt(from(unique("ip")), account).ok, false);
});

// The ceilings are per app: these use an app of their own, so the tests above don't share them.
test("Flux: a request its address refused doesn't count toward the app's ceiling", () => {
  const app = unique("ceiling-app");
  const busy = unique("busy-address");
  for (let i = 0; i < 1000; i++) checkAppPasswordAttempt(app, `${unique("m")}@example.test`, busy);
  // Only the first 10 of those reached the ceiling: the rest of it is still there for everyone else.
  let passed = 0;
  for (let i = 0; i < APP_PASSWORD_CHECKS_PER_MINUTE - 10; i++) {
    if (checkAppPasswordAttempt(app, `${unique("m")}@example.test`, unique("ip")).ok) passed++;
  }
  assert.equal(passed, APP_PASSWORD_CHECKS_PER_MINUTE - 10);
  assert.equal(checkAppPasswordAttempt(app, `${unique("m")}@example.test`, unique("ip")).ok, false, "and then the ceiling holds");
});

test("Flux pre-login: 30 per address, and a ceiling of 6000 a minute counting only what addresses let through", () => {
  const req = new Request("https://athion.me/api/auth/flux/prelogin", { method: "POST" });
  const name = unique("prelogin-app");
  const one = unique("addr");
  for (let i = 0; i < 30; i++) assert.equal(checkPreloginAttempt(req, { name, clientAddress: one }).ok, true);
  for (let i = 0; i < 500; i++) assert.equal(checkPreloginAttempt(req, { name, clientAddress: one }).ok, false);
  assert.equal(APP_PRELOGINS_PER_MINUTE, 6000);
  let passed = 0;
  for (let i = 0; i < APP_PRELOGINS_PER_MINUTE; i++) if (checkPreloginAttempt(req, { name, clientAddress: unique("addr") }).ok) passed++;
  assert.equal(passed, APP_PRELOGINS_PER_MINUTE - 30, "the refused 500 took none of it");
});

test("vault-status: 120 per member address and per account every 15 minutes", () => {
  const email = `${unique("member")}@example.test`;
  for (let i = 0; i < 120; i++) assert.equal(checkAppStatusAttempt("flux", email, unique("ip")).ok, true);
  assert.equal(checkAppStatusAttempt("flux", email, unique("ip")).ok, false);
  const address = unique("ip");
  for (let i = 0; i < 120; i++) assert.equal(checkAppStatusAttempt("flux", `${unique("m")}@example.test`, address).ok, true);
  assert.equal(checkAppStatusAttempt("flux", `${unique("m")}@example.test`, address).ok, false);
});
