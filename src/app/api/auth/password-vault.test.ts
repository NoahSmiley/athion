// athion.me's own password routes end to end, against a running Athion and its throwaway database
// (docs/PASSWORD_VAULT.md): pre-login, sign-in and its one-time upgrade, signup, the reset link,
// changing the password, and the two audiences' keys. Run as the other end-to-end tests are:
//
//   ATHION_TEST_URL=http://127.0.0.1:4860 \
//   ATHION_TEST_DATABASE_URL=postgres://athion@127.0.0.1:4861/athion_test \
//   ATHION_TEST_APP_SECRET=<the server's IDE_APP_SECRET_FLUX> \
//   ATHION_TEST_JWT_SECRET=<the server's JWT_SECRET> \
//   node --import tsx --test src/app/api/auth/password-vault.test.ts
//
// Skipped unless the first three are set (and the one test that needs a session from before,
// unless the fourth is), and refused unless the database is on this machine.

import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { after, before, describe, test } from "node:test";
import pg from "pg";
import { deriveKeys, isSalt, sealVault } from "../../../lib/auth/kdf";
import { DB_URL, APP_SECRET, asWeb, call, cookieOf, credentialsFor, insertKeyed, insertLegacy, keysFor, run, signIn, skipUnlessServer, webKeyFor } from "./test-support";

const PASSWORD = "correct horse battery staple";
const NEW_PASSWORD = "granite heron lantern sixty";
const bearer = { authorization: `Bearer ${APP_SECRET}` };
const fluxLogin = (login: string, authKey: string) => call("/api/auth/flux/login", { json: { login, authKey, clientAddress: `pv-${randomBytes(4).toString("hex")}` }, headers: bearer });

describe("password routes on athion.me", { skip: skipUnlessServer }, () => {
  let db: pg.Pool;
  let n = 0;
  const who = () => {
    n += 1;
    return { email: `pv-${n}-${run}@example.test`, username: `pv-${n}-${run}` };
  };
  const row = async (id: string) =>
    (
      await db.query(
        "select password_hash, kdf_salt, kdf_params, web_auth_key_hash, flux_auth_key_hash, dm_vault, dm_vault_epoch from users where id = $1",
        [id],
      )
    ).rows[0];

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

  test("pre-login: an unknown login, and an account from before, get a made-up salt, the same each time and the shape of a real one", async () => {
    const a = await call("/api/auth/prelogin", { json: { login: `nobody-${run}@example.test` } });
    assert.equal(a.status, 200);
    assert.deepEqual(Object.keys(a.body).sort(), ["kdf", "salt"]);
    assert.ok(isSalt(a.body.salt));
    assert.deepEqual(a.body.kdf, { alg: "argon2id", m: 131072, t: 3, p: 1 });
    const again = await call("/api/auth/prelogin", { json: { login: `﻿ NOBODY-${run}@Example.TEST ` } });
    assert.deepEqual(again.body, a.body, "trimmed (U+FEFF too) and case-insensitive, and stable");

    const u = who();
    const keyed = await insertKeyed(db, { ...u, password: PASSWORD });
    for (const login of [u.email, u.username, u.email.toUpperCase()]) {
      assert.deepEqual((await call("/api/auth/prelogin", { json: { login } })).body, { salt: keyed.salt, kdf: keyed.kdf }, login);
    }
    const l = who();
    const legacy = await insertLegacy(db, { ...l, password: PASSWORD });
    const pre = await call("/api/auth/prelogin", { json: { login: l.email } });
    assert.ok(isSalt(pre.body.salt));
    assert.equal((await row(legacy.id)).kdf_salt, null, "nothing is written for an account from before");
    assert.deepEqual((await call("/api/auth/prelogin", { json: { login: l.email } })).body, pre.body);
    assert.equal((await call("/api/auth/prelogin", { json: {} })).status, 400);
  });

  test("every page route refuses a request with no Origin, or another site's", async () => {
    for (const path of [
      "/api/auth/prelogin",
      "/api/auth/login",
      "/api/auth/signup",
      "/api/auth/setup-code/claim",
      "/api/auth/password/first",
      "/api/auth/password/first/check",
      "/api/auth/reset-password/check",
      "/api/auth/reset-password/confirm",
      "/api/auth/ide/reauth",
      "/api/auth/ide/approve",
    ]) {
      assert.equal((await call(path, { json: { login: "x@example.test" }, origin: null })).status, 403, `${path}, no Origin`);
      assert.equal((await call(path, { json: { login: "x@example.test" }, origin: "https://evil.example" })).status, 403, `${path}, another site`);
    }
    const u = who();
    await insertKeyed(db, { ...u, password: PASSWORD });
    const cookie = await signIn(u.email, PASSWORD);
    assert.equal((await call("/api/me/password", { json: {}, cookie, origin: null })).status, 403);
  });

  test("an account from before upgrades on one screen: the old password checked once, a new one chosen, verifiers of the new keys only", async () => {
    const u = who();
    const legacy = await insertLegacy(db, { ...u, password: PASSWORD });
    const anyKey = await webKeyFor(u.email, PASSWORD);
    const asked = await call("/api/auth/login", { json: { login: u.email, authKey: anyKey } });
    assert.deepEqual([asked.status, asked.body.upgrade], [409, true]);
    assert.equal(cookieOf(asked), undefined);

    const next = await credentialsFor(NEW_PASSWORD);
    const wrong = await call("/api/auth/login", { json: { login: u.email, password: "not the password", ...asWeb(next) } });
    assert.equal(wrong.status, 401);
    const noHash = await call("/api/auth/login", { json: { login: u.email, password: PASSWORD, ...asWeb(next), fluxKeyHash: undefined } });
    assert.equal(noHash.status, 400, "the new fluxKey's hash is required");
    assert.ok((await row(legacy.id)).password_hash, "still from before");

    const upgraded = await call("/api/auth/login", { json: { login: u.email, password: PASSWORD, ...asWeb(next) } });
    assert.equal(upgraded.status, 200, upgraded.text);
    assert.ok(cookieOf(upgraded));
    const after = await row(legacy.id);
    assert.equal(after.password_hash, null, "bcrypt is forgotten");
    assert.equal(after.kdf_salt, next.salt);
    assert.match(after.web_auth_key_hash, /^scrypt\$32768\$8\$1\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{43}$/);
    assert.match(after.flux_auth_key_hash, /^scrypt\$32768\$8\$1\$/);
    assert.deepEqual([after.dm_vault, after.dm_vault_epoch], [null, 1], "the vault is dropped (there was none) and the epoch moves on");

    // From now on the new password's keys, each for its own audience; the old password, never.
    assert.equal((await call("/api/auth/login", { json: { login: u.username, authKey: next.webKey } })).status, 200);
    assert.equal((await fluxLogin(u.email, next.fluxKey)).status, 200, "the fluxKey, set from its hash, signs in to Flux");
    assert.equal((await call("/api/auth/login", { json: { login: u.email, password: PASSWORD, ...asWeb(await credentialsFor("another one entirely")) } })).status, 401);
    assert.equal((await call("/api/auth/login", { json: { email: u.email, password: PASSWORD } })).status, 400, "the old form of request");
  });

  test("each audience's key signs in only there: a fluxKey never on athion.me, a webKey never in Flux", async () => {
    const u = who();
    const k = await insertKeyed(db, { ...u, password: PASSWORD });
    assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: k.webKey } })).status, 200);
    assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: k.fluxKey } })).status, 401);
    assert.equal((await fluxLogin(u.email, k.fluxKey)).status, 200);
    assert.equal((await fluxLogin(u.email, k.webKey)).status, 401);
    // A key hash isn't a key either.
    assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: k.webKeyHash } })).status, 401);
  });

  test("an unknown login, an account without a password and a wrong key all answer 401 alike", async () => {
    const u = who();
    await db.query("insert into users (email, username) values ($1, $2)", [u.email, u.username]);
    const k = who();
    await insertKeyed(db, { ...k, password: PASSWORD });
    const wrongKey = (await credentialsFor("something else entirely")).webKey;
    for (const login of [`nobody-${run}@example.test`, u.email, k.email]) {
      const a = await call("/api/auth/login", { json: { login, authKey: wrongKey } });
      assert.deepEqual([a.status, a.body], [401, { error: "Invalid email or password" }], login);
    }
    assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: "short" } })).status, 400);
  });

  test("signup stores both verifiers (the fluxKey's from its hash); parameters below the floor, or no fluxKeyHash, are refused", async () => {
    const issuer = await insertKeyed(db, { ...who(), password: PASSWORD });
    const code = `pv-invite-${run}`;
    await db.query("insert into invite_codes (code, issued_by, expires_at) values ($1, $2, now() + interval '1 day')", [code, issuer.id]);
    const u = who();
    const c = await credentialsFor(PASSWORD);
    const base = { email: u.email, displayName: "Riley", inviteCode: code };
    assert.equal((await call("/api/auth/signup", { json: { ...base, ...asWeb(c), kdf: { alg: "argon2id", m: 8192, t: 1, p: 1 } } })).status, 400);
    assert.equal((await call("/api/auth/signup", { json: { ...base, ...asWeb(c), fluxKeyHash: undefined } })).status, 400);
    assert.equal((await call("/api/auth/signup", { json: { ...base, password: PASSWORD } })).status, 400);
    const ok = await call("/api/auth/signup", { json: { ...base, ...asWeb(c) } });
    assert.equal(ok.status, 200, ok.text);
    const { rows: [made] } = await db.query("select id from users where email = $1", [u.email]);
    const stored = await row(made.id);
    assert.deepEqual([stored.password_hash, stored.kdf_salt, JSON.parse(stored.kdf_params), stored.dm_vault_epoch], [null, c.salt, c.kdf, 0]);
    assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: c.webKey } })).status, 200);
    assert.equal((await fluxLogin(u.email, c.fluxKey)).status, 200);
  });

  test("changing the password signed in drops the vault and moves the epoch on; the old password stops working everywhere", async () => {
    const u = who();
    const k = await insertKeyed(db, { ...u, password: PASSWORD });
    const cookie = await signIn(u.email, PASSWORD);
    await db.query("update users set dm_vault = $1 where id = $2", [await sealVault(randomBytes(32), k.unlockKey), k.id]);
    const next = await credentialsFor(NEW_PASSWORD);

    assert.equal((await call("/api/me/password", { json: { oldAuthKey: k.webKey, ...asWeb(next) } })).status, 401, "signed out");
    const wrongOld = await call("/api/me/password", { cookie, json: { oldAuthKey: next.webKey, ...asWeb(next) } });
    assert.deepEqual([wrongOld.status, wrongOld.body.reason], [401, "invalid"]);
    const fluxOld = await call("/api/me/password", { cookie, json: { oldAuthKey: k.fluxKey, ...asWeb(next) } });
    assert.equal(fluxOld.status, 401, "the current password's fluxKey isn't what this page checks");
    assert.equal((await call("/api/me/password", { cookie, json: { oldAuthKey: k.webKey, ...asWeb(next), fluxKeyHash: "x" } })).status, 400);
    assert.ok((await row(k.id)).dm_vault, "nothing changed yet");

    const changed = await call("/api/me/password", { cookie, json: { oldAuthKey: k.webKey, ...asWeb(next) } });
    assert.deepEqual([changed.status, changed.body], [200, { ok: true, epoch: 1 }], changed.text);
    const stored = await row(k.id);
    assert.deepEqual([stored.dm_vault, stored.dm_vault_epoch, stored.kdf_salt], [null, 1, next.salt]);
    assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: k.webKey } })).status, 401);
    assert.equal((await fluxLogin(u.email, k.fluxKey)).status, 401);
    assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: next.webKey } })).status, 200);
    assert.equal((await fluxLogin(u.email, next.fluxKey)).status, 200);
  });

  // A session from before is made here as the old sign-in did, which takes the server's JWT_SECRET.
  const jwtSecret = process.env.ATHION_TEST_JWT_SECRET ?? "";
  test("an account from before changes its password signed in: 409 first, then the current password once", { skip: jwtSecret ? false : "set ATHION_TEST_JWT_SECRET to run" }, async () => {
    const u = who();
    const legacy = await insertLegacy(db, { ...u, password: PASSWORD });
    const { SignJWT } = await import("jose");
    const token = await new SignJWT({ sub: legacy.id }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(jwtSecret));
    const cookie = `auth_token=${token}`;
    const next = await credentialsFor(NEW_PASSWORD);
    const first = await call("/api/me/password", { cookie, json: { oldAuthKey: await webKeyFor(u.email, PASSWORD), ...asWeb(next) } });
    assert.deepEqual([first.status, first.body.upgrade], [409, true]);
    assert.equal((await call("/api/me/password", { cookie, json: { password: "not it", ...asWeb(next) } })).status, 401);
    const done = await call("/api/me/password", { cookie, json: { password: PASSWORD, ...asWeb(next) } });
    assert.deepEqual([done.status, done.body], [200, { ok: true, epoch: 1 }], done.text);
    const stored = await row(legacy.id);
    assert.deepEqual([stored.password_hash, stored.kdf_salt], [null, next.salt]);
    assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: next.webKey } })).status, 200);
  });

  test("a reset by email names the account, then sets both verifiers, drops the vault and moves the epoch on", async () => {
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
    const done = await call("/api/auth/reset-password/confirm", { json: { token, ...asWeb(next) } });
    assert.equal(done.status, 200, done.text);
    const stored = await row(k.id);
    assert.deepEqual([stored.dm_vault, stored.dm_vault_epoch, stored.kdf_salt], [null, 1, next.salt]);
    assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: next.webKey } })).status, 200);
    assert.equal((await fluxLogin(u.email, next.fluxKey)).status, 200);
    assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: k.webKey } })).status, 401);
    assert.equal((await call("/api/auth/reset-password/confirm", { json: { token, ...asWeb(await credentialsFor(PASSWORD)) } })).status, 400, "once");
    assert.equal((await call("/api/auth/reset-password/check", { json: { token } })).status, 400);
  });

  test("on athion.me only wrong keys count against an account: right ones never lock it, and a wrong one's address is held off alone", async () => {
    const u = who();
    const k = await insertKeyed(db, { ...u, password: PASSWORD });
    const wrong = (await credentialsFor("not it at all")).webKey;
    for (let i = 0; i < 30; i++) assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: k.webKey } })).status, 200, `right ${i + 1}`);
    const ip = `pv-busy-${run}`;
    for (let i = 0; i < 10; i++) assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: wrong }, ip })).status, 401);
    assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: k.webKey }, ip })).status, 429, "that address is held off");
    assert.equal((await call("/api/auth/login", { json: { login: u.email, authKey: k.webKey } })).status, 200, "the member, from elsewhere, isn't");
    const derived = await keysFor(u.email, PASSWORD);
    const own = await deriveKeys(PASSWORD, k.salt, k.kdf);
    assert.deepEqual([derived.webKey, derived.fluxKey], [own.webKey, own.fluxKey], "pre-login gives the account's own salt");
  });

  test("a signed-in browser approves at most 10 app sign-ins an hour per account, and an address 30", async () => {
    const codes: string[] = [];
    const newCode = async () => {
      const res = await call("/api/auth/ide/initiate", { method: "POST", origin: null });
      assert.equal(res.status, 200, res.text);
      codes.push(res.body.code);
      return res.body.code as string;
    };
    try {
      const a = who();
      await insertKeyed(db, { ...a, password: PASSWORD });
      const cookie = await signIn(a.email, PASSWORD);
      for (let i = 0; i < 10; i++) {
        assert.equal((await call("/api/auth/ide/approve", { json: { code: await newCode() }, cookie })).status, 200, `approval ${i + 1}`);
      }
      const busy = await call("/api/auth/ide/approve", { json: { code: await newCode() }, cookie });
      assert.deepEqual([busy.status, busy.body.reason], [429, "busy"]);
      assert.ok(Number(busy.headers.get("retry-after")) > 0);

      // One address, several accounts: 30 an hour from it.
      const ip = `pv-approve-${run}`;
      let approved = 0;
      for (let acct = 0; acct < 4; acct++) {
        const b = who();
        await insertKeyed(db, { ...b, password: PASSWORD });
        const c = await signIn(b.email, PASSWORD);
        for (let i = 0; i < 9; i++) if ((await call("/api/auth/ide/approve", { json: { code: await newCode() }, cookie: c, ip })).status === 200) approved++;
      }
      assert.equal(approved, 30);
    } finally {
      await db.query("delete from ide_auth_codes where code = any($1)", [codes]);
    }
  });

  // athion.me sessions end on a password change or reset (lib/auth/session.ts): every way of telling.
  const sessionState = async (cookie: string) => {
    const me = await call("/api/auth/me", { cookie });
    const page = await call("/settings", { cookie });
    const api = await call("/api/me/profile", { method: "PATCH", json: {}, cookie });
    return { me: me.body.user?.email ?? null, page: page.status, api: api.status };
  };
  const assertSignedIn = async (cookie: string, email: string, what: string) =>
    assert.deepEqual(await sessionState(cookie), { me: email, page: 200, api: 400 }, `${what}: signed in`);
  const assertEnded = async (cookie: string, what: string) => {
    const state = await sessionState(cookie);
    assert.deepEqual([state.me, state.page, state.api], [null, 307, 401], `${what}: the session has ended`);
  };
  const generation = async (id: string) => (await db.query("select session_generation from users where id = $1", [id])).rows[0].session_generation as number;
  const mintedSession = async (id: string, gen?: number) => {
    const { SignJWT } = await import("jose");
    const claims: Record<string, unknown> = { sub: id };
    if (gen !== undefined) claims.gen = gen;
    const token = await new SignJWT(claims).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(jwtSecret));
    return `auth_token=${token}`;
  };

  test("changing the password on athion.me ends every other athion.me session; the browser that changed it gets a new one", async () => {
    const u = who();
    const k = await insertKeyed(db, { ...u, password: PASSWORD });
    const here = await signIn(u.email, PASSWORD);
    const elsewhere = await signIn(u.email, PASSWORD);
    await assertSignedIn(elsewhere, u.email, "before");
    const next = await credentialsFor(NEW_PASSWORD);
    const changed = await call("/api/me/password", { cookie: here, json: { oldAuthKey: k.webKey, ...asWeb(next) } });
    assert.equal(changed.status, 200, changed.text);
    assert.equal(await generation(k.id), 1);
    await assertEnded(elsewhere, "another browser");
    await assertEnded(here, "the old cookie of the browser that changed it");
    const fresh = cookieOf(changed);
    assert.ok(fresh, "the changing browser gets a new session");
    await assertSignedIn(fresh!, u.email, "the changing browser");
    await assertSignedIn(await signIn(u.email, NEW_PASSWORD), u.email, "a new sign-in");
  });

  test("a reset by email, a password changed in Flux, and a setup code claimed over a password each end every athion.me session", { skip: jwtSecret ? false : "set ATHION_TEST_JWT_SECRET to run" }, async () => {
    // Reset by email.
    const r = who();
    const kr = await insertKeyed(db, { ...r, password: PASSWORD });
    const before = await signIn(r.email, PASSWORD);
    const token = randomBytes(32).toString("base64url");
    await db.query("insert into password_reset_tokens (user_id, token_hash, expires_at) values ($1, $2, now() + interval '1 hour')", [kr.id, createHash("sha256").update(token).digest("hex")]);
    assert.equal((await call("/api/auth/reset-password/confirm", { json: { token, ...asWeb(await credentialsFor(NEW_PASSWORD)) } })).status, 200);
    await assertEnded(before, "after a reset by email");

    // A password changed in Flux.
    const f = who();
    const kf = await insertKeyed(db, { ...f, password: PASSWORD });
    const onWeb = await signIn(f.email, PASSWORD);
    const next = await credentialsFor(NEW_PASSWORD);
    const changed = await call("/api/auth/flux/password", {
      json: { email: f.email, oldAuthKey: kf.fluxKey, salt: next.salt, kdf: next.kdf, authKey: next.fluxKey, session: createHash("sha256").update(randomBytes(8)).digest("base64url"), clientAddress: `pv-${run}-f` },
      headers: bearer,
      origin: null,
    });
    assert.equal(changed.status, 200, changed.text);
    await assertEnded(onWeb, "after a password change in Flux");

    // A setup code claimed at the door over the password (the vault drops with it).
    const c = who();
    const kc = await insertKeyed(db, { ...c, password: PASSWORD });
    const claimed = await signIn(c.email, PASSWORD);
    const digits = String(Math.floor(Math.random() * 1e12)).padStart(12, "0");
    const { createHmac } = await import("node:crypto");
    await db.query("insert into setup_codes (user_id, code_hash, expires_at) values ($1, $2, now() + interval '1 day')", [
      kc.id,
      createHmac("sha256", jwtSecret).update(`athion-setup-code:${digits}`).digest("hex"),
    ]);
    const door = await call("/api/auth/setup-code/claim", { json: { code: digits, ...asWeb(await credentialsFor(NEW_PASSWORD)) } });
    assert.equal(door.status, 200, door.text);
    await assertEnded(claimed, "after a setup code claimed over the password");
    await assertSignedIn(cookieOf(door)!, c.email, "the browser at the door");
    await db.query("delete from member_events where user_id = $1", [kc.id]);
  });

  test("a first password set through Flux, and the one-time upgrade, end the athion.me sessions made before", { skip: jwtSecret ? false : "set ATHION_TEST_JWT_SECRET to run" }, async () => {
    // First password through Flux, for an account the owner added (a session minted for it, as any before).
    const m = who();
    const { rows: [added] } = await db.query<{ id: string }>("insert into users (email, username) values ($1, $2) returning id", [m.email, m.username]);
    const old = await mintedSession(added.id, 0);
    await assertSignedIn(old, m.email, "before the first password");
    const credential = createHash("sha256").update(randomBytes(32).toString("hex")).digest("hex");
    await db.query("insert into password_reset_tokens (user_id, token_hash, purpose, expires_at) values ($1, $2, 'first-password', now() + interval '30 days')", [
      added.id,
      createHash("sha256").update(credential).digest("hex"),
    ]);
    const c = await credentialsFor(PASSWORD);
    const chosen = await call("/api/auth/flux/first-password", {
      json: { email: m.email, passwordToken: credential, salt: c.salt, kdf: c.kdf, authKey: c.fluxKey, clientAddress: `pv-${run}-m` },
      headers: bearer,
      origin: null,
    });
    assert.equal(chosen.status, 200, chosen.text);
    await assertEnded(old, "after a first password set through Flux");

    // The upgrade of an account from before, from another browser.
    const l = who();
    const legacy = await insertLegacy(db, { ...l, password: PASSWORD });
    const fromBefore = await mintedSession(legacy.id);
    await assertSignedIn(fromBefore, l.email, "a session token from before generations (no gen) counts as 0");
    const next = await credentialsFor(NEW_PASSWORD);
    const upgraded = await call("/api/auth/login", { json: { login: l.email, password: PASSWORD, ...asWeb(next) } });
    assert.equal(upgraded.status, 200, upgraded.text);
    await assertEnded(fromBefore, "after the upgrade");
    await assertSignedIn(cookieOf(upgraded)!, l.email, "the upgrading browser");
    assert.equal(await generation(legacy.id), 1);
  });

  test("an account from before signs in on athion.me with the password it has: the page sends it once with keys derived from it, and from then on that password signs in here and in Flux", async () => {
    const u = who();
    const legacy = await insertLegacy(db, { ...u, password: PASSWORD });
    // What the page does (components/password/client.ts, signIn): the keys from pre-login's salt first.
    const first = await keysFor(u.email, PASSWORD);
    const asked = await call("/api/auth/login", { json: { login: u.email, authKey: first.webKey, fluxKey: first.fluxKey } });
    assert.deepEqual([asked.status, asked.body.upgrade], [409, true]);

    // Then, with nothing shown, keys from the same password with a fresh salt, and the password.
    const same = await credentialsFor(PASSWORD);
    const wrong = await call("/api/auth/login", { json: { login: u.email, password: "not it at all", ...asWeb(same) } });
    assert.deepEqual([wrong.status, wrong.body.error], [401, "Invalid email or password"]);
    assert.ok((await row(legacy.id)).password_hash, "still from before");

    const moved = await call("/api/auth/login", { json: { login: u.username, password: PASSWORD, ...asWeb(same) } });
    assert.equal(moved.status, 200, moved.text);
    assert.ok(cookieOf(moved));
    const stored = await row(legacy.id);
    assert.deepEqual([stored.password_hash, stored.kdf_salt, stored.dm_vault_epoch], [null, same.salt, 1]);
    const events = await db.query("select kind, detail from member_events where user_id = $1", [legacy.id]);
    assert.deepEqual(events.rows, [{ kind: "upgraded", detail: "web" }]);

    // The same password signs in as any keyed account's does, on athion.me and in Flux.
    assert.ok(await signIn(u.email, PASSWORD));
    const fluxKey = (await keysFor(u.email, PASSWORD, "/api/auth/flux/prelogin", bearer)).fluxKey;
    assert.equal((await fluxLogin(u.username, fluxKey)).status, 200);
  });

  test("/login shows its sign-in to a member signed in on an account from before, and sends anyone else on", { skip: jwtSecret ? false : "set ATHION_TEST_JWT_SECRET to run" }, async () => {
    const l = who();
    const legacy = await insertLegacy(db, { ...l, password: PASSWORD });
    const fromBefore = await mintedSession(legacy.id);
    await assertSignedIn(fromBefore, l.email, "signed in from before");
    const shown = await call("/login", { cookie: fromBefore });
    assert.equal(shown.status, 200, "the sign-in that moves the account over");
    assert.equal((await call("/signup", { cookie: fromBefore })).status, 307, "only the sign-in");

    const k = who();
    const keyed = await insertKeyed(db, { ...k, password: PASSWORD });
    const sent = await call("/login?redirect=/settings", { cookie: await mintedSession(keyed.id, 0) });
    assert.deepEqual([sent.status, new URL(sent.headers.get("location")!, "http://x").pathname], [307, "/settings"]);

    // Once moved over, the new session is sent on like anyone's.
    const moved = await call("/api/auth/login", { json: { login: l.email, password: PASSWORD, ...asWeb(await credentialsFor(PASSWORD)) } });
    assert.equal(moved.status, 200, moved.text);
    assert.equal((await call("/login", { cookie: cookieOf(moved)! })).status, 307);
  });
});
