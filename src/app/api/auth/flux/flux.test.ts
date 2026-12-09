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
let addresses = 0;
/**
 * A request as Flux's server sends it, with its secret, or with `headers` in place of it (null:
 * none). Each names a member address of its own (`clientAddress`, which Athion counts requests by)
 * unless the body gives one, so limits trip only where a test means them to.
 */
const flux = (route: string, json: Record<string, unknown>, headers: Record<string, string> | null = bearer) =>
  call(`/api/auth/flux/${route}`, { json: { clientAddress: `member-${run}-${++addresses}`, ...json }, headers: headers ?? undefined });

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
    for (const route of ["prelogin", "login", "confirm", "vault", "password", "first-password", "vault-status"]) {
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
    assert.equal((await flux("prelogin", { login: u.email, clientAddress: "x".repeat(65) })).status, 400, "clientAddress: up to 64 characters");
    assert.equal((await flux("prelogin", { login: u.email, clientAddress: 7 })).status, 400);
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

  test("first-password: with the token's hash, for the account it names, once, only while it has no password", async () => {
    const u = who();
    const { rows: [m] } = await db.query<{ id: string }>("insert into users (email, username, display_name) values ($1, $2, 'Quinn') returning id", [u.email, u.username]);
    const someoneElse = await insertKeyed(db, { ...who(), password: PASSWORD });
    const raw = randomBytes(32).toString("hex");
    const passwordToken = createHash("sha256").update(raw).digest("hex");
    await db.query("insert into password_reset_tokens (user_id, token_hash, purpose, expires_at) values ($1, $2, 'first-password', now() + interval '1 day')", [m.id, passwordToken]);
    const c = await credentialsFor(PASSWORD);
    const email = u.email;

    assert.equal((await flux("first-password", { email, passwordToken: raw.slice(0, 63), ...strip(c) })).status, 410);
    assert.deepEqual((await flux("first-password", { email, passwordToken: createHash("sha256").update("other").digest("hex"), ...strip(c) })).body.reason, "invalid");
    assert.equal((await flux("first-password", { email, passwordToken, ...strip(c), salt: "nope" })).status, 400);
    // The token is this account's only: without an email, or with another account's, it is refused and left unspent.
    for (const other of [undefined, `fx-${n}-${run}@example.test`, `nobody-${run}@example.test`, u.username]) {
      const refused = await flux("first-password", { email: other, passwordToken, ...strip(c) });
      assert.deepEqual([refused.status, refused.body.reason], [410, "invalid"], String(other));
    }
    assert.ok(someoneElse.id);
    const { rows: [unspent] } = await db.query("select used_at from password_reset_tokens where token_hash = $1", [passwordToken]);
    assert.equal(unspent.used_at, null);
    const chosen = await flux("first-password", { email: ` ${email.toUpperCase()} `, passwordToken, ...strip(c) });
    assert.deepEqual([chosen.status, chosen.body], [200, { member: { id: m.id, email: u.email, displayName: "Quinn", username: u.username } }]);
    const stored = await row(m.id);
    assert.equal(stored.kdf_salt, c.salt);
    assert.equal(stored.password_hash, null);
    assert.equal((await flux("login", { login: u.email, authKey: c.authKey })).status, 200);
    const again = await flux("first-password", { email, passwordToken, ...strip(await credentialsFor(NEW_PASSWORD)) });
    assert.deepEqual([again.status, again.body.reason], [410, "invalid"], "the token is spent");

    // A token for an account that has a password by now: 409.
    const raw2 = randomBytes(32).toString("hex");
    const token2 = createHash("sha256").update(raw2).digest("hex");
    await db.query("insert into password_reset_tokens (user_id, token_hash, purpose, expires_at) values ($1, $2, 'first-password', now() + interval '1 day')", [m.id, token2]);
    const has = await flux("first-password", { email, passwordToken: token2, ...strip(await credentialsFor(NEW_PASSWORD)) });
    assert.deepEqual([has.status, has.body.reason], [409, "has_password"]);
    assert.equal((await flux("login", { login: u.email, authKey: c.authKey })).status, 200, "the password chosen first still works");
  });

  test("a wrong key is 401 { reason: 'invalid' } on every route that checks one; only a bad secret is 401 otherwise", async () => {
    const u = who();
    const k = await insertKeyed(db, { ...u, password: PASSWORD });
    const wrong = (await credentialsFor("not it at all")).authKey;
    const next = await credentialsFor(NEW_PASSWORD);
    for (const [route, json] of [
      ["login", { login: u.email, authKey: wrong }],
      ["confirm", { email: u.email, authKey: wrong }],
      ["vault", { email: u.email, authKey: wrong, dmVault: await sealVault(randomBytes(32), k.unlockKey), epoch: 0 }],
      ["password", { email: u.email, oldAuthKey: wrong, ...strip(next), dmVault: null }],
    ] as const) {
      const res = await flux(route, json);
      assert.deepEqual([res.status, res.body], [401, { error: "Invalid email or password", reason: "invalid" }], route);
      const noSecret = await flux(route, json, null);
      assert.deepEqual([noSecret.status, noSecret.body.reason], [401, "app_secret"], route);
    }
  });

  test("one member address gets 10 checks every 15 minutes; others, and athion.me, aren't held up by it", async () => {
    const a = await insertKeyed(db, { ...who(), password: PASSWORD });
    const b = await insertKeyed(db, { ...who(), password: PASSWORD });
    const emailA = `fx-${n - 1}-${run}@example.test`;
    const emailB = `fx-${n}-${run}@example.test`;
    const clientAddress = `198.51.100.${n}-${run}`;
    const wrong = (await credentialsFor("not it at all")).authKey;
    for (let i = 0; i < 10; i++) {
      assert.equal((await flux("confirm", { email: i % 2 ? emailA : emailB, authKey: wrong, clientAddress })).status, 401, `check ${i + 1}`);
    }
    const busy = await flux("confirm", { email: emailA, authKey: a.authKey, clientAddress });
    assert.deepEqual([busy.status, busy.body.reason], [429, "busy"]);
    assert.equal((await flux("confirm", { email: emailA, authKey: a.authKey })).status, 200, "from another member address");
    assert.equal((await flux("confirm", { email: emailB, authKey: b.authKey })).status, 200);
  });

  test("vault-status: the epoch and whether a vault is stored, without a password; it follows a reset by email", async () => {
    const u = who();
    const k = await insertKeyed(db, { ...u, password: PASSWORD });
    const status = (email: string, extra: Record<string, unknown> = {}) => flux("vault-status", { email, ...extra });

    assert.deepEqual([(await status(u.email)).status, (await status(u.email)).body], [200, { epoch: 0, vault: false }]);
    await flux("vault", { email: u.email, authKey: k.authKey, dmVault: await sealVault(randomBytes(32), k.unlockKey), epoch: 0 });
    assert.deepEqual((await status(` ${u.email.toUpperCase()} `)).body, { epoch: 0, vault: true }, "trimmed and case-insensitive");

    const token = randomBytes(32).toString("base64url");
    await db.query("insert into password_reset_tokens (user_id, token_hash, expires_at) values ($1, $2, now() + interval '1 hour')", [
      k.id,
      createHash("sha256").update(token).digest("hex"),
    ]);
    const reset = await credentialsFor(NEW_PASSWORD);
    assert.equal((await call("/api/auth/reset-password/confirm", { json: { token, ...strip(reset) } })).status, 200);
    assert.deepEqual((await status(u.email)).body, { epoch: 1, vault: false }, "after a reset by email");

    await flux("vault", { email: u.email, authKey: reset.authKey, dmVault: await sealVault(randomBytes(32), reset.unlockKey), epoch: 1 });
    assert.deepEqual((await status(u.email)).body, { epoch: 1, vault: true }, "a new vault, at the new epoch");

    const unknown = await status(`nobody-${run}@example.test`);
    assert.deepEqual([unknown.status, unknown.body.reason], [404, "unknown"]);
    for (const json of [{ email: u.username }, {}, { email: u.email, clientAddress: "x".repeat(65) }]) {
      const bad = await flux("vault-status", json);
      assert.deepEqual([bad.status, bad.body.reason], [400, "bad_request"], JSON.stringify(json));
    }
    const noSecret = await flux("vault-status", { email: u.email }, null);
    assert.deepEqual([noSecret.status, noSecret.body.reason], [401, "app_secret"]);
    const wrongSecret = await flux("vault-status", { email: u.email }, { authorization: `Bearer ${APP_SECRET}x` });
    assert.deepEqual([wrongSecret.status, wrongSecret.body.reason], [401, "app_secret"]);
  });

  test("vault-status: 120 asks per account and per member address every 15 minutes, apart from password checks", async () => {
    const u = who();
    const k = await insertKeyed(db, { ...u, password: PASSWORD });
    const other = await insertKeyed(db, { ...who(), password: PASSWORD });
    const otherEmail = `fx-${n}-${run}@example.test`;
    let last = 0;
    for (let i = 0; i < 120; i++) last = (await flux("vault-status", { email: u.email })).status;
    assert.equal(last, 200);
    const busy = await flux("vault-status", { email: u.email });
    assert.deepEqual([busy.status, busy.body.reason], [429, "busy"]);
    assert.ok(Number(busy.headers.get("retry-after")) > 0);
    assert.equal((await flux("confirm", { email: u.email, authKey: k.authKey })).status, 200, "password checks count apart");
    assert.equal((await flux("vault-status", { email: otherEmail })).status, 200, "another account");

    const clientAddress = `203.0.113.${n}-${run}`;
    for (let i = 0; i < 120; i++) last = (await flux("vault-status", { email: `nobody-${i}-${run}@example.test`, clientAddress })).status;
    assert.equal(last, 404);
    const addressBusy = await flux("vault-status", { email: otherEmail, clientAddress });
    assert.deepEqual([addressBusy.status, addressBusy.body.reason], [429, "busy"], "one member address");
    assert.equal((await flux("vault-status", { email: otherEmail })).status, 200, "from another address");
    assert.ok(other.id);
  });

  // Last: it uses up this account's Flux limit for 15 minutes.
  test("past 25 checks for one account in 15 minutes, Flux answers 429 busy even to the right key; athion.me's sign-in has its own count", async () => {
    const u = who();
    const k = await insertKeyed(db, { ...u, password: PASSWORD });
    const wrongKey = (await credentialsFor("not it at all")).authKey;
    let last = 0;
    for (let i = 0; i < 25; i++) last = (await flux("confirm", { email: u.email, authKey: wrongKey })).status;
    assert.equal(last, 401);
    const busy = await flux("login", { login: u.email, authKey: k.authKey });
    assert.deepEqual([busy.status, busy.body.reason], [429, "busy"]);
    assert.ok(Number(busy.headers.get("retry-after")) > 0);
    assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: k.authKey } })).status, 200, "athion.me isn't locked by Flux's count");

    // And the reverse: athion.me's sign-in used up for another account leaves Flux working for it.
    const v = who();
    const kv = await insertKeyed(db, { ...v, password: PASSWORD });
    for (let i = 0; i < 25; i++) await call("/api/auth/login", { json: { login: v.email, authKey: wrongKey } });
    assert.equal((await call("/api/auth/login", { json: { login: v.email, authKey: kv.authKey } })).status, 429);
    assert.equal((await flux("confirm", { email: v.email, authKey: kv.authKey })).status, 200, "Flux isn't locked by athion.me's count");
  });
});
