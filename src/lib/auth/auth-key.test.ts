// What Athion stores of a key (scrypt over its SHA-256), the made-up salts of pre-login, and how
// logins are normalized.
//
//   node --import tsx --test src/lib/auth/auth-key.test.ts

import assert from "node:assert/strict";
import { createHash, hkdfSync, randomBytes, scryptSync } from "node:crypto";
import test from "node:test";
import { burnKeyCheck, digestOfKey, fakeSalt, normalizeLogin, preloginSecret, verifierFromDigest, verifierFromKey, verifyKey } from "./auth-key";
import { fromB64u, isSalt, keyHash, readKeyHash, toB64u } from "./kdf";

process.env.JWT_SECRET = "a-test-jwt-secret-that-is-long-enough-0123456789";
delete process.env.PRELOGIN_SECRET;

const key = () => toB64u(randomBytes(32));

test("a verifier is scrypt N=2^15 r=8 p=1 over SHA-256 of the key's 32 bytes, in the stored form", async () => {
  const k = key();
  const stored = await verifierFromKey(k);
  const m = /^scrypt\$32768\$8\$1\$([A-Za-z0-9_-]{22})\$([A-Za-z0-9_-]{43})$/.exec(stored);
  assert.ok(m, stored);
  const digest = createHash("sha256").update(fromB64u(k)!).digest();
  const expected = scryptSync(digest, fromB64u(m[1])!, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  assert.equal(m[2], toB64u(new Uint8Array(expected)));
  assert.notEqual(await verifierFromKey(k), stored, "a fresh salt each time");
  await assert.rejects(verifierFromKey("not a key"));
});

test("a verifier set from the key's hash (as the other audience sends it) checks the key itself", async () => {
  const k = key();
  const hash = await keyHash(k);
  assert.deepEqual(readKeyHash(hash), digestOfKey(k));
  const stored = await verifierFromDigest(readKeyHash(hash)!);
  assert.equal(await verifyKey(k, stored), true);
  assert.equal(await verifyKey(hash, stored), false, "the hash itself isn't the key");
  await assert.rejects(verifierFromDigest(new Uint8Array(31)));
});

test("verify: the right key only; a wrong, malformed or missing verifier is false, never an error", async () => {
  const k = key();
  const stored = await verifierFromKey(k);
  assert.equal(await verifyKey(k, stored), true);
  assert.equal(await verifyKey(key(), stored), false);
  const bytes = fromB64u(k)!;
  bytes[31] ^= 1;
  assert.equal(await verifyKey(toB64u(bytes), stored), false, "one bit off");
  assert.equal(await verifyKey("short", stored), false);
  for (const bad of [null, undefined, "", "$2a$12$abcdefghijklmnopqrstuv", stored.replace("$32768$", "$1024$"), stored.replace("$8$1$", "$1$1$"), stored.slice(0, -1), stored + "A"]) {
    assert.equal(await verifyKey(k, bad), false, String(bad));
  }
});

test("verify takes about as long for a missing verifier, a wrong key and the right key", async () => {
  const k = key();
  const stored = await verifierFromKey(k);
  const time = async (f: () => Promise<unknown>) => {
    const t0 = performance.now();
    for (let i = 0; i < 3; i++) await f();
    return (performance.now() - t0) / 3;
  };
  const right = await time(() => verifyKey(k, stored));
  const wrong = await time(() => verifyKey(key(), stored));
  const none = await time(() => verifyKey(k, null));
  const burn = await time(() => burnKeyCheck());
  for (const [name, t] of Object.entries({ wrong, none, burn })) {
    assert.ok(t > right / 3 && t < right * 3, `${name} ${t.toFixed(1)} ms vs right ${right.toFixed(1)} ms`);
  }
});

test("logins: JavaScript's trim (Unicode White_Space except U+0085, plus U+FEFF) off both ends, then lowercase; nothing else", () => {
  assert.equal(normalizeLogin("﻿﻿Alice@Example.com "), "alice@example.com", "U+FEFF goes, however many");
  assert.equal(normalizeLogin("  　 Riley\t\n\r   "), "riley");
  assert.equal(normalizeLogin("\u0085riley\u0085"), "\u0085riley\u0085", "U+0085 stays (not in JavaScript's trim)");
  assert.equal(normalizeLogin("​riley"), "​riley", "U+200B isn't White_Space: it stays");
  assert.equal(normalizeLogin("ＲＩＬＥＹ"), "ｒｉｌｅｙ", "no NFKC: fullwidth letters stay fullwidth");
  assert.equal(normalizeLogin("İstanbul"), "i̇stanbul");
});

test("the made-up salt is HMAC-SHA256(secret, 'athion-prelogin-v1:' + login)[0..16], the same each time", () => {
  const s = fakeSalt("Nobody@Example.com");
  assert.ok(isSalt(s), "the shape of a real salt: 16 bytes, 22 characters");
  assert.equal(s.length, 22);
  assert.equal(fakeSalt("nobody@example.com"), s, "logins are trimmed and lowercased");
  assert.equal(fakeSalt("﻿ NOBODY@example.COM "), s);
  assert.notEqual(fakeSalt("somebody@example.com"), s);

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
