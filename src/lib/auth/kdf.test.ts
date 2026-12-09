// The password derivation against the shared test vectors (kdf.vectors.json, the same file the
// Flux app checks itself against), the parameter floor and ceiling, and the DM vault's form.
//
//   node --import tsx --test src/lib/auth/kdf.test.ts

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  ISSUED_KDF,
  KdfRefused,
  VaultWontOpen,
  argon2Master,
  deriveKeys,
  deriveRaw,
  fromB64u,
  hkdf32,
  isAuthKey,
  isDmVault,
  isSalt,
  kdfJson,
  keyHash,
  newSalt,
  openVault,
  parseKdf,
  readSalt,
  sealVault,
  toB64u,
} from "./kdf";

type Vector = {
  password: string;
  salt: string;
  kdf: { alg: string; m: number; t: number; p: number };
  master: string;
  fluxKey: string;
  fluxKeyHash: string;
  webKey: string;
  webKeyHash: string;
  unlockKey: string;
};
// The shared vectors: Flux, FluxKit and athion.me check the same file, byte for byte.
const vectors: Vector[] = JSON.parse(readFileSync(new URL("./kdf.vectors.json", import.meta.url), "utf8"));

test("every vector: Argon2id master, then webKey, fluxKey and unlockKey by HKDF, and the key hashes, byte for byte", async () => {
  assert.equal(vectors.length, 4);
  for (const v of vectors) {
    const at = `${v.password} m=${v.kdf.m}`;
    const master = await argon2Master(v.password, readSalt(v.salt)!, v.kdf);
    assert.equal(toB64u(master), v.master, `master, ${at}`);
    assert.equal(toB64u(await hkdf32(master, "athion-auth-web-v1")), v.webKey, `webKey, ${at}`);
    assert.equal(toB64u(await hkdf32(master, "athion-auth-flux-v1")), v.fluxKey, `fluxKey, ${at}`);
    assert.equal(toB64u(await hkdf32(master, "athion-dm-unlock-v1")), v.unlockKey, `unlockKey, ${at}`);
    assert.equal(await keyHash(v.webKey), v.webKeyHash, `webKeyHash, ${at}`);
    assert.equal(await keyHash(v.fluxKey), v.fluxKeyHash, `fluxKeyHash, ${at}`);
    assert.notEqual(v.webKey, v.fluxKey, "one key per audience");
  }
  await assert.rejects(keyHash("not a key"));
});

test("deriveRaw and deriveKeys give the vectors' keys for parameters within the floor, and refuse the one below it", async () => {
  for (const v of vectors) {
    if (v.kdf.m < 65536) {
      await assert.rejects(deriveRaw(v.password, v.salt, v.kdf), KdfRefused);
      await assert.rejects(deriveKeys(v.password, v.salt, v.kdf), KdfRefused);
      continue;
    }
    const raw = await deriveRaw(v.password, v.salt, v.kdf);
    assert.equal(toB64u(raw.webKey), v.webKey);
    assert.equal(toB64u(raw.fluxKey), v.fluxKey);
    assert.equal(toB64u(raw.unlockKey), v.unlockKey);
    const keys = await deriveKeys(v.password, v.salt, v.kdf);
    assert.equal(keys.webKey, v.webKey);
    assert.equal(keys.fluxKey, v.fluxKey);
    assert.equal(keys.unlockKey.extractable, false, "the unlockKey can be used, never read");
    assert.deepEqual(keys.unlockKey.usages.sort(), ["decrypt", "encrypt"]);
  }
});

test("the password is NFKC-normalized and never trimmed", async () => {
  const salt = vectors[0].salt;
  const kdf = vectors[0].kdf;
  // "ﬁ" (U+FB01) is "fi" under NFKC; a precomposed and a decomposed "e" with acute are the same password.
  const a = await deriveKeys("ﬁne étude here", salt, kdf);
  const b = await deriveKeys("fine étude here", salt, kdf);
  assert.equal(a.webKey, b.webKey);
  assert.equal(a.fluxKey, b.fluxKey);
  const spaced = await deriveKeys(" fine étude here ", salt, kdf);
  assert.notEqual(spaced.webKey, a.webKey);
});

test("parameters below the floor or above the ceiling are refused, one at a time", () => {
  assert.deepEqual(parseKdf(ISSUED_KDF), { alg: "argon2id", m: 131072, t: 3, p: 1 });
  assert.deepEqual(parseKdf({ alg: "argon2id", m: 65536, t: 3, p: 1 }), { alg: "argon2id", m: 65536, t: 3, p: 1 }, "the floor itself");
  assert.deepEqual(parseKdf({ alg: "argon2id", m: 1048576, t: 10, p: 4 }), { alg: "argon2id", m: 1048576, t: 10, p: 4 }, "the ceiling itself");
  for (const kdf of [
    { alg: "argon2id", m: 65535, t: 3, p: 1 },
    { alg: "argon2id", m: 131072, t: 2, p: 1 },
    { alg: "argon2id", m: 131072, t: 3, p: 0 },
    { alg: "argon2id", m: 1048577, t: 3, p: 1 },
    { alg: "argon2id", m: 131072, t: 11, p: 1 },
    { alg: "argon2id", m: 131072, t: 3, p: 5 },
    { alg: "argon2i", m: 131072, t: 3, p: 1 },
    { alg: "argon2d", m: 131072, t: 3, p: 1 },
    { alg: "argon2id", m: 131072.5, t: 3, p: 1 },
    { alg: "argon2id", m: "131072", t: 3, p: 1 },
    { alg: "argon2id", m: 131072, t: 3 },
    { m: 131072, t: 3, p: 1 },
    null,
    [],
    "argon2id",
  ]) {
    assert.equal(parseKdf(kdf), null, JSON.stringify(kdf));
  }
});

test("parameters are stored as exactly four keys, and read back from that JSON", () => {
  const stored = kdfJson({ ...ISSUED_KDF });
  assert.equal(stored, '{"alg":"argon2id","m":131072,"t":3,"p":1}');
  assert.deepEqual(parseKdf(stored), ISSUED_KDF);
  assert.equal(parseKdf('{"alg":"argon2id","m":1024,"t":1,"p":1}'), null);
  assert.equal(parseKdf("{not json"), null);
});

test("salts, keys and key hashes travel as canonical base64url of 16 and 32 bytes", () => {
  for (let i = 0; i < 50; i++) {
    const salt = newSalt();
    assert.match(salt, /^[A-Za-z0-9_-]{22}$/);
    assert.ok(isSalt(salt));
  }
  assert.notEqual(newSalt(), newSalt());
  assert.ok(isSalt("AAECAwQFBgcICQoLDA0ODw"));
  assert.ok(!isSalt("AAECAwQFBgcICQoLDA0ODx"), "unused low bits set: not the canonical encoding");
  assert.ok(!isSalt("AAECAwQFBgcICQoLDA0ODw=="), "no padding");
  assert.ok(!isSalt("AAECAwQFBgcICQoLDA0OD+"), "base64url, not base64");
  assert.ok(!isSalt("AAECAwQFBgcICQoLDA0O"), "15 bytes");
  for (const v of vectors) for (const k of [v.webKey, v.fluxKey, v.webKeyHash, v.fluxKeyHash]) assert.ok(isAuthKey(k));
  assert.ok(!isAuthKey(vectors[0].salt));
  assert.ok(!isAuthKey(vectors[0].webKey.slice(0, 42)));
  assert.ok(!isAuthKey(null) && !isAuthKey(42) && !isAuthKey(["x"]));
  assert.equal(fromB64u("A"), null);
});

test("a vault seals 32 bytes with the unlockKey, opens only with that key, and has the v1 form", async () => {
  const v = vectors[2];
  const { unlockKey } = await deriveKeys(v.password, v.salt, v.kdf);
  const other = await deriveKeys("a different password entirely", v.salt, v.kdf);
  const secret = crypto.getRandomValues(new Uint8Array(32));

  const vault = await sealVault(secret, unlockKey);
  assert.match(vault, /^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{64}$/);
  assert.ok(isDmVault(vault));
  assert.deepEqual(await openVault(vault, unlockKey), secret);
  assert.notEqual(await sealVault(secret, unlockKey), vault, "a fresh iv each time");
  await assert.rejects(openVault(vault, other.unlockKey), VaultWontOpen);

  // The AAD is "athion-dm-vault-v1": a vault sealed without it doesn't open.
  const iv = new Uint8Array(12);
  const raw = await deriveRaw(v.password, v.salt, v.kdf);
  const key = await crypto.subtle.importKey("raw", raw.unlockKey, "AES-GCM", false, ["encrypt"]);
  const noAad = `v1.${toB64u(iv)}.${toB64u(new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, secret)))}`;
  assert.ok(isDmVault(noAad));
  await assert.rejects(openVault(noAad, unlockKey), VaultWontOpen);
  const withAad = `v1.${toB64u(iv)}.${toB64u(new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode("athion-dm-vault-v1") }, key, secret)))}`;
  assert.deepEqual(await openVault(withAad, unlockKey), secret);

  const flipped = vault.slice(0, -2) + (vault.at(-2) === "A" ? "B" : "A") + vault.at(-1);
  await assert.rejects(openVault(flipped, unlockKey), VaultWontOpen);
  for (const bad of ["", "v1..", "v2." + vault.slice(3), vault + "A", vault.replace("v1.", "v1.A"), null, 7]) {
    assert.equal(isDmVault(bad), false, String(bad));
  }
  await assert.rejects(sealVault(new Uint8Array(31), unlockKey));
});
