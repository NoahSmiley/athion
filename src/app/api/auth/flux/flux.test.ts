// Flux's server-to-server routes end to end (docs/PASSWORD_VAULT.md, section 5), against a running
// Athion and its throwaway database, with Flux's secret as the server has it in IDE_APP_SECRET_FLUX:
//
//   ATHION_TEST_URL=http://127.0.0.1:4860 \
//   ATHION_TEST_DATABASE_URL=postgres://athion@127.0.0.1:4861/athion_test \
//   ATHION_TEST_APP_SECRET=<the server's IDE_APP_SECRET_FLUX> \
//   node --import tsx --test src/app/api/auth/flux/flux.test.ts
//
// Skipped unless all three are set, and refused unless the database is on this machine. It uses up
// one account's sign-in limit (a fresh one) and about half of Flux's password checks for a minute.

import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { after, before, describe, test } from "node:test";
import pg from "pg";
import { isSalt, openVault, sealVault } from "../../../../lib/auth/kdf";
import { APP_SECRET, DB_URL, authKeyFor, call, credentialsFor, insertKeyed, insertLegacy, run, skipUnlessServer } from "../test-support";

const PASSWORD = "correct horse battery staple";
const NEW_PASSWORD = "granite heron lantern sixty";
const bearer = { authorization: `Bearer ${APP_SECRET}` };
const strip = ({ unlockKey: _, ...c }: Awaited<ReturnType<typeof credentialsFor>>) => c;
/** A request as Flux's server sends it, with its secret, or with `headers` in place of it (null: none). */
const flux = (route: string, json: unknown, headers: Record<string, string> | null = bearer) =>
  call(`/api/auth/flux/${route}`, { json, headers: headers ?? undefined });

describe("Flux's password routes", { skip: skipUnlessServer }, () => {
  let db: pg.Pool;
  let n = 0;
  const who = () => {
    n += 1;
    return { email: `fx-${n}-${run}@example.test`, username: `fx-${n}-${run}` };
  };
  const row = async (id: string) =>
    (await db.query("select password_hash, kdf_salt, auth_key_hash, dm_vault, dm_vault_epoch from users where id = $1", [id])).rows[0];

  before(() => {
    db = new pg.Pool({ connectionString: DB_URL });
  });
  after(async () => {
    if (!db) return;
    await db.query("delete from member_events where user_id in (select id from users where email like $1)", [`fx-%-${run}@example.test`]);
    await db.query("delete from users where email like $1", [`fx-%-${run}@example.test`]);
    await db.end();
  });

  test("every route wants Flux's secret: 401 without it, a wrong one, or another scheme", async () => {
    for (const route of ["prelogin", "login", "confirm", "vault", "password", "first-password"]) {
      for (const headers of [null, { authorization: `Bearer ${APP_SECRET.slice(1)}` }, { authorization: `Basic ${APP_SECRET}` }]) {
        const res = await flux(route, { login: "x@example.test" }, headers);
        assert.equal(res.status, 401, `${route} ${JSON.stringify(headers)}`);
        assert.equal(res.body.reason, "app_secret");
        assert.equal(res.headers.get("www-authenticate"), "Bearer");
      }
    }
  });

  test("prelogin answers as athion.me's: a real account's salt, or a made-up one of the same shape", async () => {
    const u = who();
    const k = await insertKeyed(db, { ...u, password: PASSWORD });
    assert.deepEqual((await flux("prelogin", { login: u.username })).body, { salt: k.salt, kdf: k.kdf });
    const fake = await flux("prelogin", { login: `nobody-${run}@example.test` });
    assert.equal(fake.status, 200);
    assert.ok(isSalt(fake.body.salt));
    assert.deepEqual(fake.body.kdf, { alg: "argon2id", m: 131072, t: 3, p: 1 });
    assert.deepEqual((await call("/api/auth/prelogin", { json: { login: `nobody-${run}@example.test` } })).body, fake.body, "the same as the website's");
    assert.equal((await flux("prelogin", {})).status, 400);
  });

  test("login: the member and the vault; 401 for a wrong key or an unknown login; 409 upgrade for an account from before", async () => {
    const u = who();
    const k = await insertKeyed(db, { ...u, password: PASSWORD, displayName: "Riley" });
    const ok = await flux("login", { login: u.email, authKey: k.authKey });
    assert.equal(ok.status, 200, ok.text);
    assert.deepEqual(ok.body, { member: { id: k.id, email: u.email, displayName: "Riley", username: u.username }, vault: { dmVault: null, epoch: 0 } });
    assert.equal((await flux("login", { login: u.username.toUpperCase(), authKey: k.authKey })).status, 200, "a username, any case");

    const wrong = await flux("login", { login: u.email, authKey: (await credentialsFor("not it at all")).authKey });
    assert.deepEqual([wrong.status, wrong.body.reason], [401, "invalid"]);
    const unknown = await flux("login", { login: `nobody-${run}@example.test`, authKey: k.authKey });
    assert.deepEqual([unknown.status, unknown.body.reason], [401, "invalid"]);

    const l = who();
    await insertLegacy(db, { ...l, password: PASSWORD });
    const legacyKey = await authKeyFor(l.email, PASSWORD, "/api/auth/flux/prelogin", bearer);
    const legacy = await flux("login", { login: l.email, authKey: legacyKey });
    assert.deepEqual([legacy.status, legacy.body.reason], [409, "upgrade"]);
    assert.equal((await flux("login", { login: u.email, authKey: "short" })).status, 400);
  });

  test("confirm: the vault for the right key only", async () => {
    const u = who();
    const k = await insertKeyed(db, { ...u, password: PASSWORD });
    assert.deepEqual((await flux("confirm", { email: u.email, authKey: k.authKey })).body, { vault: { dmVault: null, epoch: 0 } });
    assert.equal((await flux("confirm", { email: u.email, authKey: (await credentialsFor("not it at all")).authKey })).status, 401);
    assert.equal((await flux("confirm", { email: u.username, authKey: k.authKey })).status, 400, "an email, as Flux provisions by");
  });

  test("vault: set only where there is none, only at the current epoch, only with the right key", async () => {
    const u = who();
    const k = await insertKeyed(db, { ...u, password: PASSWORD });
    const v = randomBytes(32);
    const dmVault = await sealVault(v, k.unlockKey);

    assert.equal((await flux("vault", { email: u.email, authKey: k.authKey, dmVault: "v1.nope", epoch: 0 })).status, 400);
    assert.equal((await flux("vault", { email: u.email, authKey: k.authKey, dmVault, epoch: -1 })).status, 400);
    const wrongKey = await flux("vault", { email: u.email, authKey: (await credentialsFor("not it at all")).authKey, dmVault, epoch: 0 });
    assert.equal(wrongKey.status, 401);
    const wrongEpoch = await flux("vault", { email: u.email, authKey: k.authKey, dmVault, epoch: 3 });
    assert.deepEqual([wrongEpoch.status, wrongEpoch.body.reason, wrongEpoch.body.epoch], [409, "epoch", 0]);
    assert.equal((await row(k.id)).dm_vault, null);

    const set = await flux("vault", { email: u.email, authKey: k.authKey, dmVault, epoch: 0 });
    assert.deepEqual([set.status, set.body], [200, { epoch: 0 }]);
    const raced = await flux("vault", { email: u.email, authKey: k.authKey, dmVault: await sealVault(randomBytes(32), k.unlockKey), epoch: 0 });
    assert.deepEqual([raced.status, raced.body.reason], [409, "exists"]);
    const fetched = await flux("confirm", { email: u.email, authKey: k.authKey });
    assert.deepEqual(fetched.body.vault, { dmVault, epoch: 0 }, "the loser fetches the winner's");
    assert.deepEqual(Buffer.from(await openVault(fetched.body.vault.dmVault, k.unlockKey)), v);
    assert.deepEqual((await flux("login", { login: u.email, authKey: k.authKey })).body.vault, { dmVault, epoch: 0 });
  });

  test("password: the vault rewrapped is required when there is one; the old key stops working", async () => {
    const u = who();
    const k = await insertKeyed(db, { ...u, password: PASSWORD });
    const next = await credentialsFor(NEW_PASSWORD);
    const v = randomBytes(32);

    const stray = await flux("password", { email: u.email, oldAuthKey: k.authKey, ...strip(next), dmVault: await sealVault(v, next.unlockKey) });
    assert.deepEqual([stray.status, stray.body.reason], [400, "no_vault"]);

    await flux("vault", { email: u.email, authKey: k.authKey, dmVault: await sealVault(v, k.unlockKey), epoch: 0 });
    const missing = await flux("password", { email: u.email, oldAuthKey: k.authKey, ...strip(next) });
    assert.deepEqual([missing.status, missing.body.reason], [400, "vault_required"]);
    const nulled = await flux("password", { email: u.email, oldAuthKey: k.authKey, ...strip(next), dmVault: null });
    assert.deepEqual([nulled.status, nulled.body.reason], [400, "vault_required"]);
    const weak = await flux("password", { email: u.email, oldAuthKey: k.authKey, ...strip(next), kdf: { alg: "argon2id", m: 4096, t: 3, p: 1 }, dmVault: await sealVault(v, next.unlockKey) });
    assert.equal(weak.status, 400);
    const wrongOld = await flux("password", { email: u.email, oldAuthKey: next.authKey, ...strip(next), dmVault: await sealVault(v, next.unlockKey) });
    assert.equal(wrongOld.status, 401);

    const rewrapped = await sealVault(v, next.unlockKey);
    const changed = await flux("password", { email: u.email, oldAuthKey: k.authKey, ...strip(next), dmVault: rewrapped });
    assert.deepEqual([changed.status, changed.body], [200, { ok: true }]);
    assert.equal((await flux("confirm", { email: u.email, authKey: k.authKey })).status, 401, "the old password is gone");
    const now = await flux("confirm", { email: u.email, authKey: next.authKey });
    assert.deepEqual(now.body.vault, { dmVault: rewrapped, epoch: 0 });
    assert.deepEqual(Buffer.from(await openVault(rewrapped, next.unlockKey)), v);
  });

  test("a reset by email, or a new setup code at the door, clears the vault and moves the epoch on", async () => {
    const u = who();
    const k = await insertKeyed(db, { ...u, password: PASSWORD });
    await flux("vault", { email: u.email, authKey: k.authKey, dmVault: await sealVault(randomBytes(32), k.unlockKey), epoch: 0 });

    const token = randomBytes(32).toString("base64url");
    await db.query("insert into password_reset_tokens (user_id, token_hash, expires_at) values ($1, $2, now() + interval '1 hour')", [
      k.id,
      createHash("sha256").update(token).digest("hex"),
    ]);
    const reset = await credentialsFor(NEW_PASSWORD);
    assert.equal((await call("/api/auth/reset-password/confirm", { json: { token, ...strip(reset) } })).status, 200);
    const after = await flux("login", { login: u.email, authKey: reset.authKey });
    assert.deepEqual(after.body.vault, { dmVault: null, epoch: 1 });

    // A computer that signed in before the reset, still holding epoch 0, can't store its vault.
    const stale = await flux("vault", { email: u.email, authKey: reset.authKey, dmVault: await sealVault(randomBytes(32), reset.unlockKey), epoch: 0 });
    assert.deepEqual([stale.status, stale.body.reason, stale.body.epoch], [409, "epoch", 1]);
    const fresh = await flux("vault", { email: u.email, authKey: reset.authKey, dmVault: await sealVault(randomBytes(32), reset.unlockKey), epoch: 1 });
    assert.deepEqual([fresh.status, fresh.body], [200, { epoch: 1 }]);
    assert.equal((await row(k.id)).dm_vault_epoch, 1);
  });

  test("first-password: with the token's hash, once, only for an account without a password", async () => {
    const u = who();
    const { rows: [m] } = await db.query<{ id: string }>("insert into users (email, username, display_name) values ($1, $2, 'Quinn') returning id", [u.email, u.username]);
    const raw = randomBytes(32).toString("hex");
    const passwordToken = createHash("sha256").update(raw).digest("hex");
    await db.query("insert into password_reset_tokens (user_id, token_hash, purpose, expires_at) values ($1, $2, 'first-password', now() + interval '1 day')", [m.id, passwordToken]);
    const c = await credentialsFor(PASSWORD);

    assert.equal((await flux("first-password", { passwordToken: raw.slice(0, 63), ...strip(c) })).status, 410);
    assert.deepEqual((await flux("first-password", { passwordToken: createHash("sha256").update("other").digest("hex"), ...strip(c) })).body.reason, "invalid");
    assert.equal((await flux("first-password", { passwordToken, ...strip(c), salt: "nope" })).status, 400);
    const chosen = await flux("first-password", { passwordToken, ...strip(c) });
    assert.deepEqual([chosen.status, chosen.body], [200, { member: { id: m.id, email: u.email, displayName: "Quinn", username: u.username } }]);
    const stored = await row(m.id);
    assert.equal(stored.kdf_salt, c.salt);
    assert.equal(stored.password_hash, null);
    assert.equal((await flux("login", { login: u.email, authKey: c.authKey })).status, 200);
    const again = await flux("first-password", { passwordToken, ...strip(await credentialsFor(NEW_PASSWORD)) });
    assert.deepEqual([again.status, again.body.reason], [410, "invalid"], "the token is spent");

    // A token for an account that has a password by now: 409.
    const raw2 = randomBytes(32).toString("hex");
    const token2 = createHash("sha256").update(raw2).digest("hex");
    await db.query("insert into password_reset_tokens (user_id, token_hash, purpose, expires_at) values ($1, $2, 'first-password', now() + interval '1 day')", [m.id, token2]);
    const has = await flux("first-password", { passwordToken: token2, ...strip(await credentialsFor(NEW_PASSWORD)) });
    assert.deepEqual([has.status, has.body.reason], [409, "has_password"]);
    assert.equal((await flux("login", { login: u.email, authKey: c.authKey })).status, 200, "the password chosen first still works");
  });

  // Last: it uses up this account's sign-in limit for 15 minutes.
  test("past 25 checks for one account in 15 minutes, even the right key gets 429 busy, here and on athion.me", async () => {
    const u = who();
    const k = await insertKeyed(db, { ...u, password: PASSWORD });
    const wrongKey = (await credentialsFor("not it at all")).authKey;
    let last = 0;
    for (let i = 0; i < 25; i++) last = (await flux("confirm", { email: u.email, authKey: wrongKey })).status;
    assert.equal(last, 401);
    const busy = await flux("login", { login: u.email, authKey: k.authKey });
    assert.deepEqual([busy.status, busy.body.reason], [429, "busy"]);
    assert.ok(Number(busy.headers.get("retry-after")) > 0);
    assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: k.authKey } })).status, 429, "shared with athion.me's sign-in");
  });
});
