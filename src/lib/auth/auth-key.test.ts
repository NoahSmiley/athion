// What Athion stores of an authKey (scrypt), and the made-up salts of pre-login.
//
//   node --import tsx --test src/lib/auth/auth-key.test.ts

import assert from "node:assert/strict";
import { hkdfSync, randomBytes, scryptSync } from "node:crypto";
import test from "node:test";
import { burnAuthKeyCheck, fakeSalt, hashAuthKey, normalizeLogin, preloginSecret, verifyAuthKey } from "./auth-key";
import { fromB64u, isSalt, toB64u } from "./kdf";

process.env.JWT_SECRET = "a-test-jwt-secret-that-is-long-enough-0123456789";
delete process.env.PRELOGIN_SECRET;

const key = () => toB64u(randomBytes(32));

test("an authKey's hash is scrypt N=2^15 r=8 p=1 over its 32 bytes, in the stored form", async () => {
  const authKey = key();
  const stored = await hashAuthKey(authKey);
  const m = /^scrypt\$32768\$8\$1\$([A-Za-z0-9_-]{22})\$([A-Za-z0-9_-]{43})$/.exec(stored);
  assert.ok(m, stored);
  const expected = scryptSync(fromB64u(authKey)!, fromB64u(m[1])!, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  assert.equal(m[2], toB64u(new Uint8Array(expected)));
  assert.notEqual(await hashAuthKey(authKey), stored, "a fresh salt each time");
  await assert.rejects(hashAuthKey("not a key"));
});

test("verify: the right key only; a wrong, malformed or missing hash is false, never an error", async () => {
  const authKey = key();
  const stored = await hashAuthKey(authKey);
  assert.equal(await verifyAuthKey(authKey, stored), true);
  assert.equal(await verifyAuthKey(key(), stored), false);
  // One bit off in the key.
  const bytes = fromB64u(authKey)!;
  bytes[31] ^= 1;
  assert.equal(await verifyAuthKey(toB64u(bytes), stored), false);
  assert.equal(await verifyAuthKey("short", stored), false);
  for (const bad of [null, undefined, "", "$2a$12$abcdefghijklmnopqrstuv", stored.replace("$32768$", "$1024$"), stored.replace("$8$1$", "$1$1$"), stored.slice(0, -1), stored + "A"]) {
    assert.equal(await verifyAuthKey(authKey, bad), false, String(bad));
  }
});

test("verify takes about as long for a missing hash, a wrong key and the right key", async () => {
  const authKey = key();
  const stored = await hashAuthKey(authKey);
  const time = async (f: () => Promise<unknown>) => {
    const t0 = performance.now();
    for (let i = 0; i < 3; i++) await f();
    return (performance.now() - t0) / 3;
  };
  const right = await time(() => verifyAuthKey(authKey, stored));
  const wrong = await time(() => verifyAuthKey(key(), stored));
  const none = await time(() => verifyAuthKey(authKey, null));
  const burn = await time(() => burnAuthKeyCheck());
  for (const [name, t] of Object.entries({ wrong, none, burn })) {
    assert.ok(t > right / 3 && t < right * 3, `${name} ${t.toFixed(1)} ms vs right ${right.toFixed(1)} ms`);
  }
});

test("the made-up salt is HMAC-SHA256(secret, 'athion-prelogin-v1:' + login)[0..16], the same each time", () => {
  const s = fakeSalt("Nobody@Example.com");
  assert.ok(isSalt(s), "the shape of a real salt: 16 bytes, 22 characters");
  assert.equal(s.length, 22);
  assert.equal(fakeSalt("nobody@example.com"), s, "logins are trimmed and lowercased");
  assert.equal(fakeSalt("  NOBODY@example.COM "), s);
  assert.notEqual(fakeSalt("somebody@example.com"), s);
  assert.equal(normalizeLogin("  Riley "), "riley");

  // With no PRELOGIN_SECRET, the key is HKDF-SHA256 of JWT_SECRET: stable across restarts.
  const derived = new Uint8Array(hkdfSync("sha256", process.env.JWT_SECRET!, new Uint8Array(0), "athion-prelogin-secret-v1", 32));
  assert.deepEqual(preloginSecret(), derived);

  process.env.PRELOGIN_SECRET = "p".repeat(40);
  try {
    assert.notEqual(fakeSalt("nobody@example.com"), s, "its own secret makes other salts");
    assert.equal(fakeSalt("nobody@example.com"), fakeSalt("nobody@example.com"));
    process.env.PRELOGIN_SECRET = "too short";
    assert.throws(() => fakeSalt("nobody@example.com"));
  } finally {
    delete process.env.PRELOGIN_SECRET;
  }
});
