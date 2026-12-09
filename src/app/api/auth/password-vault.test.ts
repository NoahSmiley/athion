// athion.me's own password routes end to end, against a running Athion and its throwaway database
// (docs/PASSWORD_VAULT.md): pre-login, sign-in with its one-time upgrade, signup, the reset link,
// and changing the password with the DM vault. Run as the other end-to-end tests are:
//
//   ATHION_TEST_URL=http://127.0.0.1:4860 \
//   ATHION_TEST_DATABASE_URL=postgres://athion@127.0.0.1:4861/athion_test \
//   ATHION_TEST_APP_SECRET=<the server's IDE_APP_SECRET_FLUX> \
//   node --import tsx --test src/app/api/auth/password-vault.test.ts
//
// Skipped unless all three are set, and refused unless the database is on this machine.

import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { after, before, describe, test } from "node:test";
import pg from "pg";
import { deriveKeys, isSalt, openVault, sealVault } from "../../../lib/auth/kdf";
import { DB_URL, authKeyFor, call, cookieOf, credentialsFor, insertKeyed, insertLegacy, run, signIn, skipUnlessServer } from "./test-support";

const PASSWORD = "correct horse battery staple";
const NEW_PASSWORD = "granite heron lantern sixty";
const strip = ({ unlockKey: _, ...c }: Awaited<ReturnType<typeof credentialsFor>>) => c;

describe("password routes on athion.me", { skip: skipUnlessServer }, () => {
  let db: pg.Pool;
  let n = 0;
  const who = () => {
    n += 1;
    return { email: `pv-${n}-${run}@example.test`, username: `pv-${n}-${run}` };
  };
  const row = async (id: string) =>
    (await db.query("select password_hash, kdf_salt, kdf_params, auth_key_hash, dm_vault, dm_vault_epoch from users where id = $1", [id])).rows[0];

  before(() => {
    db = new pg.Pool({ connectionString: DB_URL });
  });
  after(async () => {
    if (!db) return;
    await db.query("delete from invite_codes where code like $1", [`pv-%-${run}`]);
    await db.query("delete from member_events where user_id in (select id from users where email like $1)", [`pv-%-${run}@example.test`]);
    await db.query("delete from users where email like $1", [`pv-%-${run}@example.test`]);
    await db.end();
  });

  test("pre-login: an unknown login gets a made-up salt, the same each time and the same shape as a real one", async () => {
    const a = await call("/api/auth/prelogin", { json: { login: `nobody-${run}@example.test` } });
    assert.equal(a.status, 200);
    assert.deepEqual(Object.keys(a.body).sort(), ["kdf", "salt"]);
    assert.ok(isSalt(a.body.salt));
    assert.deepEqual(a.body.kdf, { alg: "argon2id", m: 131072, t: 3, p: 1 });
    const again = await call("/api/auth/prelogin", { json: { login: ` NOBODY-${run}@Example.TEST ` } });
    assert.deepEqual(again.body, a.body, "trimmed and case-insensitive, and stable");
    assert.notEqual((await call("/api/auth/prelogin", { json: { login: `nobody2-${run}@example.test` } })).body.salt, a.body.salt);

    const u = who();
    const keyed = await insertKeyed(db, { ...u, password: PASSWORD });
    for (const login of [u.email, u.username, u.email.toUpperCase()]) {
      const real = await call("/api/auth/prelogin", { json: { login } });
      assert.deepEqual(real.body, { salt: keyed.salt, kdf: keyed.kdf }, login);
      assert.deepEqual(Object.keys(real.body).sort(), Object.keys(a.body).sort());
    }
    assert.equal((await call("/api/auth/prelogin", { json: {} })).status, 400);
    assert.equal((await call("/api/auth/prelogin", { json: { login: "x" }, headers: { origin: "https://evil.example" } })).status, 403);
  });

  test("pre-login gives an account from before a random salt, stored on the first ask and kept", async () => {
    const u = who();
    const legacy = await insertLegacy(db, { ...u, password: PASSWORD });
    assert.equal((await row(legacy.id)).kdf_salt, null);
    const first = await call("/api/auth/prelogin", { json: { login: u.email } });
    const stored = await row(legacy.id);
    assert.equal(stored.kdf_salt, first.body.salt);
    assert.deepEqual(JSON.parse(stored.kdf_params), first.body.kdf);
    assert.ok(stored.password_hash, "still the bcrypt hash until it signs in");
    assert.deepEqual((await call("/api/auth/prelogin", { json: { login: u.username } })).body, first.body);
  });

  test("an account from before upgrades once on sign-in, and from then on only the authKey signs it in", async () => {
    const u = who();
    const legacy = await insertLegacy(db, { ...u, password: PASSWORD });
    const authKey = await authKeyFor(u.email, PASSWORD);

    const asked = await call("/api/auth/login", { json: { login: u.email, authKey } });
    assert.equal(asked.status, 409);
    assert.equal(asked.body.upgrade, true);
    assert.equal(cookieOf(asked), undefined);

    // A wrong password, or a right one sent with an authKey it doesn't derive, changes nothing.
    assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey, password: "not the password" } })).status, 401);
    const otherKey = (await credentialsFor(PASSWORD)).authKey;
    assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: otherKey, password: PASSWORD } })).status, 400);
    assert.ok((await row(legacy.id)).password_hash, "still legacy");

    const upgraded = await call("/api/auth/login", { json: { login: u.email, authKey, password: PASSWORD } });
    assert.equal(upgraded.status, 200, upgraded.text);
    assert.ok(cookieOf(upgraded));
    assert.equal(upgraded.body.user.email, u.email);
    const after = await row(legacy.id);
    assert.equal(after.password_hash, null, "the bcrypt hash is gone");
    assert.match(after.auth_key_hash, /^scrypt\$32768\$8\$1\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{43}$/);
    const expected = await deriveKeys(PASSWORD, after.kdf_salt, after.kdf_params);
    assert.equal(expected.authKey, authKey);

    // Now: the authKey alone; the password is never taken again, right or wrong.
    assert.equal((await call("/api/auth/login", { json: { login: u.username, authKey } })).status, 200, "by username too");
    const withPassword = await call("/api/auth/login", { json: { login: u.email, authKey: otherKey, password: PASSWORD } });
    assert.equal(withPassword.status, 401);
    assert.equal(withPassword.body.error, "Invalid email or password");
    assert.equal((await call("/api/auth/login", { json: { email: u.email, password: PASSWORD } })).status, 400, "the old form of request");
  });

  test("an unknown login, an account without a password and a wrong key all answer 401 alike", async () => {
    const u = who();
    await db.query("insert into users (email, username) values ($1, $2)", [u.email, u.username]);
    const k = await insertKeyed(db, { ...who(), password: PASSWORD });
    const wrongKey = (await credentialsFor("something else entirely")).authKey;
    const answers = [
      await call("/api/auth/login", { json: { login: `nobody-${run}@example.test`, authKey: wrongKey } }),
      await call("/api/auth/login", { json: { login: u.email, authKey: wrongKey } }),
      await call("/api/auth/login", { json: { login: `pv-${n}-${run}@example.test`, authKey: wrongKey } }),
    ];
    for (const a of answers) assert.deepEqual([a.status, a.body], [401, { error: "Invalid email or password" }]);
    assert.ok(k.id);
    assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: "short" } })).status, 400);
  });

  test("signup stores the salt, parameters and the authKey's hash; parameters below the floor are refused", async () => {
    const issuer = await insertKeyed(db, { ...who(), password: PASSWORD });
    const code = `pv-invite-${run}`;
    await db.query("insert into invite_codes (code, issued_by, expires_at) values ($1, $2, now() + interval '1 day')", [code, issuer.id]);
    const u = who();
    const weak = await call("/api/auth/signup", {
      json: { email: u.email, displayName: "Riley", inviteCode: code, salt: "AAECAwQFBgcICQoLDA0ODw", kdf: { alg: "argon2id", m: 8192, t: 1, p: 1 }, authKey: issuer.authKey },
    });
    assert.equal(weak.status, 400);
    assert.equal((await call("/api/auth/signup", { json: { email: u.email, displayName: "Riley", inviteCode: code, password: PASSWORD } })).status, 400);
    const c = await credentialsFor(PASSWORD);
    const ok = await call("/api/auth/signup", { json: { email: u.email, displayName: "Riley", inviteCode: code, ...strip(c) } });
    assert.equal(ok.status, 200, ok.text);
    const { rows: [made] } = await db.query("select id from users where email = $1", [u.email]);
    const stored = await row(made.id);
    assert.equal(stored.password_hash, null);
    assert.equal(stored.kdf_salt, c.salt);
    assert.deepEqual(JSON.parse(stored.kdf_params), c.kdf);
    assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: c.authKey } })).status, 200);
  });

  test("the vault: the page reads it signed in; a password change needs it rewrapped when there is one, and refuses one when there isn't", async () => {
    const u = who();
    const k = await insertKeyed(db, { ...u, password: PASSWORD });
    const cookie = await signIn(u.email, PASSWORD);
    assert.equal((await call("/api/me/vault")).status, 401);
    assert.deepEqual((await call("/api/me/vault", { cookie })).body, { dmVault: null, epoch: 0 });

    // No vault yet: a dmVault is refused; then the change goes through without one.
    const next = await credentialsFor(NEW_PASSWORD);
    const stray = await sealVault(randomBytes(32), next.unlockKey);
    const refused = await call("/api/me/password", { cookie, json: { oldAuthKey: k.authKey, ...strip(next), dmVault: stray } });
    assert.equal(refused.status, 400);
    assert.equal(refused.body.reason, "no_vault");

    // With a vault: required, checked against the old key, and stored as sent.
    const v = randomBytes(32);
    await db.query("update users set dm_vault = $1 where id = $2", [await sealVault(v, k.unlockKey), k.id]);
    const missing = await call("/api/me/password", { cookie, json: { oldAuthKey: k.authKey, ...strip(next) } });
    assert.equal(missing.status, 400);
    assert.equal(missing.body.reason, "vault_required");
    const wrongOld = await call("/api/me/password", { cookie, json: { oldAuthKey: next.authKey, ...strip(next), dmVault: await sealVault(v, next.unlockKey) } });
    assert.equal(wrongOld.status, 401);
    assert.equal(wrongOld.body.reason, "invalid");

    const rewrapped = await sealVault(v, next.unlockKey);
    const changed = await call("/api/me/password", { cookie, json: { oldAuthKey: k.authKey, ...strip(next), dmVault: rewrapped } });
    assert.equal(changed.status, 200, changed.text);
    const stored = await row(k.id);
    assert.equal(stored.dm_vault, rewrapped);
    assert.equal(stored.dm_vault_epoch, 0, "a change isn't a reset");
    assert.deepEqual(Buffer.from(await openVault(stored.dm_vault, next.unlockKey)), v);
    assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: k.authKey } })).status, 401, "the old password no longer signs in");
    assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: next.authKey } })).status, 200);
    assert.equal((await call("/api/me/password", { cookie, json: { oldAuthKey: k.authKey, ...strip(next), dmVault: rewrapped }, headers: { origin: "https://evil.example" } })).status, 403);
  });

  // A session from before is made here as the old sign-in did, which takes the server's JWT_SECRET.
  const jwtSecret = process.env.ATHION_TEST_JWT_SECRET ?? "";
  test("an account from before changes its password signed in: 409 first, then the current password once", { skip: jwtSecret ? false : "set ATHION_TEST_JWT_SECRET to run" }, async () => {
    const u = who();
    const legacy = await insertLegacy(db, { ...u, password: PASSWORD });
    const { SignJWT } = await import("jose");
    const token = await new SignJWT({ sub: legacy.id }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(jwtSecret));
    const cookie = `auth_token=${token}`;
    const oldKey = await authKeyFor(u.email, PASSWORD);
    const next = await credentialsFor(NEW_PASSWORD);
    const first = await call("/api/me/password", { cookie, json: { oldAuthKey: oldKey, ...strip(next), dmVault: null } });
    assert.equal(first.status, 409);
    assert.equal(first.body.upgrade, true);
    const done = await call("/api/me/password", { cookie, json: { oldAuthKey: oldKey, ...strip(next), dmVault: null, password: PASSWORD } });
    assert.equal(done.status, 200, done.text);
    const stored = await row(legacy.id);
    assert.equal(stored.password_hash, null);
    assert.equal(stored.kdf_salt, next.salt);
    assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: next.authKey } })).status, 200);
  });

  test("a reset by email names the account, then sets the password, clears the vault and moves the epoch on", async () => {
    const u = who();
    const k = await insertKeyed(db, { ...u, password: PASSWORD });
    await db.query("update users set dm_vault = $1 where id = $2", [await sealVault(randomBytes(32), k.unlockKey), k.id]);
    const token = randomBytes(32).toString("base64url");
    await db.query("insert into password_reset_tokens (user_id, token_hash, expires_at) values ($1, $2, now() + interval '1 hour')", [
      k.id,
      createHash("sha256").update(token).digest("hex"),
    ]);
    assert.deepEqual((await call("/api/auth/reset-password/check", { json: { token } })).body, { ok: true, email: u.email, username: u.username });
    assert.equal((await call("/api/auth/reset-password/confirm", { json: { token, newPassword: NEW_PASSWORD } })).status, 400, "the old form of request");

    const next = await credentialsFor(NEW_PASSWORD);
    const done = await call("/api/auth/reset-password/confirm", { json: { token, ...strip(next) } });
    assert.equal(done.status, 200, done.text);
    const stored = await row(k.id);
    assert.equal(stored.dm_vault, null);
    assert.equal(stored.dm_vault_epoch, 1);
    assert.equal(stored.kdf_salt, next.salt);
    assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: next.authKey } })).status, 200);
    assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: k.authKey } })).status, 401);
    assert.equal((await call("/api/auth/reset-password/confirm", { json: { token, ...strip(await credentialsFor(PASSWORD)) } })).status, 400, "once");
    assert.equal((await call("/api/auth/reset-password/check", { json: { token } })).status, 400);
  });
});
