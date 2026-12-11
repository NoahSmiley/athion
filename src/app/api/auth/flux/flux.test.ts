// Flux's server-to-server routes end to end (docs/PASSWORD_VAULT.md, "Athion, Flux routes"),
// against a running Athion and its throwaway database, with Flux's secret as the server has it in
// IDE_APP_SECRET_FLUX:
//
//   ATHION_TEST_URL=http://127.0.0.1:4860 \
//   ATHION_TEST_DATABASE_URL=postgres://athion@127.0.0.1:4861/athion_test \
//   ATHION_TEST_APP_SECRET=<the server's IDE_APP_SECRET_FLUX> \
//   node --import tsx --test src/app/api/auth/flux/flux.test.ts
//
// Skipped unless all three are set, and refused unless the database is on this machine.

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { after, before, describe, test } from "node:test";
import pg from "pg";
import { isSalt, openVault, sealVault } from "../../../../lib/auth/kdf";
import { APP_SECRET, BASE, DB_URL, asFlux, asWeb, call, cookieOf, credentialsFor, insertKeyed, insertLegacy, keysFor, run, skipUnlessServer } from "../test-support";

const PASSWORD = "correct horse battery staple";
const NEW_PASSWORD = "granite heron lantern sixty";
const bearer = { authorization: `Bearer ${APP_SECRET}` };
const hex = (value: string) => createHash("sha256").update(value).digest("hex");

let requests = 0;
/** A Flux session's id as Flux sends it: base64url of SHA-256 of its session token. */
const newSession = () => createHash("sha256").update(randomBytes(32)).digest("base64url");
/**
 * A request as Flux's server sends it, with its secret, or with `headers` in place of it (null:
 * none). Each names a member address and a session of its own (`clientAddress`, `session`) unless
 * the body gives them, so limits trip only where a test means them to.
 */
const flux = (route: string, json: Record<string, unknown>, headers: Record<string, string> | null = bearer) =>
  call(`/api/auth/flux/${route}`, {
    json: { clientAddress: `member-${run}-${++requests}`, session: newSession(), ...json },
    headers: headers ?? undefined,
    origin: null,
  });
const wrongKey = async () => (await credentialsFor("not it at all")).fluxKey;

describe("Flux's password routes", { skip: skipUnlessServer }, () => {
  let db: pg.Pool;
  let n = 0;
  const who = () => {
    n += 1;
    return { email: `fx-${n}-${run}@example.test`, username: `fx-${n}-${run}` };
  };
  const row = async (id: string) =>
    (await db.query("select password_hash, kdf_salt, web_auth_key_hash, flux_auth_key_hash, dm_vault, dm_vault_epoch from users where id = $1", [id])).rows[0];
  const keyed = async () => {
    const u = who();
    return { ...u, ...(await insertKeyed(db, { ...u, password: PASSWORD, displayName: "Riley" })) };
  };

  before(() => {
    db = new pg.Pool({ connectionString: DB_URL });
  });
  after(async () => {
    if (!db) return;
    await db.query("delete from member_events where user_id in (select id from users where email like $1)", [`fx-%-${run}@example.test`]);
    await db.query("delete from users where email like $1", [`fx-%-${run}@example.test`]);
    await db.end();
  });

  test("every route wants Flux's secret: 401 { reason: 'app_secret' } without it, a wrong one, or another scheme", async () => {
    for (const route of ["prelogin", "login", "upgrade", "confirm", "vault", "vault-replace", "password", "first-password", "vault-status"]) {
      for (const headers of [null, { authorization: `Bearer ${APP_SECRET.slice(1)}` }, { authorization: `Basic ${APP_SECRET}` }]) {
        const res = await flux(route, { login: "x@example.test", email: "x@example.test" }, headers);
        assert.equal(res.status, 401, `${route} ${JSON.stringify(headers)}`);
        assert.equal(res.body.reason, "app_secret");
        assert.equal(res.headers.get("www-authenticate"), "Bearer");
      }
    }
  });

  test("prelogin answers as athion.me's: a real account's salt, or a made-up one of the same shape", async () => {
    const k = await keyed();
    assert.deepEqual((await flux("prelogin", { login: k.username })).body, { salt: k.salt, kdf: k.kdf });
    const fake = await flux("prelogin", { login: `﻿nobody-${run}@example.test` });
    assert.equal(fake.status, 200);
    assert.ok(isSalt(fake.body.salt));
    assert.deepEqual(fake.body.kdf, { alg: "argon2id", m: 131072, t: 3, p: 1 });
    assert.deepEqual((await call("/api/auth/prelogin", { json: { login: `nobody-${run}@example.test` } })).body, fake.body, "the same as the website's");
    assert.equal((await flux("prelogin", {})).status, 400);
    assert.equal((await flux("prelogin", { login: k.email, clientAddress: "x".repeat(65) })).status, 400, "clientAddress: up to 64 characters");
  });

  test("login takes the fluxKey only: the member and the vault; 401 for a webKey, a wrong key or an unknown login; 409 for an account from before", async () => {
    const k = await keyed();
    const ok = await flux("login", { login: k.email, authKey: k.fluxKey });
    assert.deepEqual([ok.status, ok.body], [200, { member: { id: k.id, email: k.email, displayName: "Riley", username: k.username }, vault: { dmVault: null, epoch: 0 } }]);
    assert.equal((await flux("login", { login: `　${k.username.toUpperCase()}`, authKey: k.fluxKey })).status, 200, "a username, any case, trimmed");
    for (const authKey of [k.webKey, await wrongKey(), k.fluxKeyHash]) {
      const res = await flux("login", { login: k.email, authKey });
      assert.deepEqual([res.status, res.body], [401, { error: "Invalid email or password", reason: "invalid" }]);
    }
    assert.equal((await flux("login", { login: `nobody-${run}@example.test`, authKey: k.fluxKey })).status, 401);
    const l = who();
    await insertLegacy(db, { ...l, password: PASSWORD });
    const legacy = await flux("login", { login: l.email, authKey: (await keysFor(l.email, PASSWORD, "/api/auth/flux/prelogin", bearer)).fluxKey });
    assert.deepEqual([legacy.status, legacy.body.reason], [409, "upgrade"]);
  });

  test("confirm, vault, vault-replace and password need the asking session's id", async () => {
    const k = await keyed();
    for (const session of [undefined, "", "short", "x".repeat(44), "+".repeat(43)]) {
      const res = await flux("confirm", { email: k.email, authKey: k.fluxKey, session });
      assert.deepEqual([res.status, res.body.reason], [400, "bad_request"], String(session));
    }
    assert.deepEqual((await flux("confirm", { email: k.email, authKey: k.fluxKey })).body, { vault: { dmVault: null, epoch: 0 } });
    assert.equal((await flux("confirm", { email: k.username, authKey: k.fluxKey })).status, 400, "an email, as Flux provisions by");
  });

  test("a wrong key is 401 { reason: 'invalid' } on every route that checks one", async () => {
    const k = await keyed();
    const wrong = await wrongKey();
    const vault = await sealVault(randomBytes(32), k.unlockKey);
    for (const [route, json] of [
      ["login", { login: k.email, authKey: wrong }],
      ["confirm", { email: k.email, authKey: wrong }],
      ["vault", { email: k.email, authKey: wrong, dmVault: vault, epoch: 0 }],
      ["vault-replace", { email: k.email, authKey: wrong, dmVault: vault, current: vault }],
      ["password", { email: k.email, oldAuthKey: wrong, ...asFlux(await credentialsFor(NEW_PASSWORD)) }],
    ] as const) {
      const res = await flux(route, json);
      assert.deepEqual([res.status, res.body], [401, { error: "Invalid email or password", reason: "invalid" }], route);
    }
  });

  test("vault: created only where there is none, only at the current epoch", async () => {
    const k = await keyed();
    const v = randomBytes(32);
    const dmVault = await sealVault(v, k.unlockKey);
    assert.equal((await flux("vault", { email: k.email, authKey: k.fluxKey, dmVault: "v1.nope", epoch: 0 })).status, 400);
    assert.equal((await flux("vault", { email: k.email, authKey: k.fluxKey, dmVault, epoch: -1 })).status, 400);
    const wrongEpoch = await flux("vault", { email: k.email, authKey: k.fluxKey, dmVault, epoch: 3 });
    assert.deepEqual([wrongEpoch.status, wrongEpoch.body.reason, wrongEpoch.body.epoch], [409, "epoch", 0]);
    assert.deepEqual((await flux("vault", { email: k.email, authKey: k.fluxKey, dmVault, epoch: 0 })).body, { epoch: 0 });
    const raced = await flux("vault", { email: k.email, authKey: k.fluxKey, dmVault: await sealVault(randomBytes(32), k.unlockKey), epoch: 0 });
    assert.deepEqual([raced.status, raced.body.reason, raced.body.epoch], [409, "exists", 0]);
    const fetched = await flux("confirm", { email: k.email, authKey: k.fluxKey });
    assert.deepEqual(fetched.body.vault, { dmVault, epoch: 0 }, "the loser fetches the winner's");
    assert.deepEqual(Buffer.from(await openVault(fetched.body.vault.dmVault, k.unlockKey)), v);
  });

  test("vault-replace: a compare-and-swap on the stored vault, the epoch left as it is", async () => {
    const k = await keyed();
    const first = await sealVault(randomBytes(32), k.unlockKey);
    const second = await sealVault(randomBytes(32), k.unlockKey);
    const third = await sealVault(randomBytes(32), k.unlockKey);

    const none = await flux("vault-replace", { email: k.email, authKey: k.fluxKey, dmVault: second, current: first });
    assert.deepEqual([none.status, none.body.reason, none.body.epoch], [409, "changed", 0], "no vault stored: nothing to replace");
    assert.equal((await row(k.id)).dm_vault, null);

    await flux("vault", { email: k.email, authKey: k.fluxKey, dmVault: first, epoch: 0 });
    for (const json of [{ dmVault: "v1.x", current: first }, { dmVault: second, current: null }, { dmVault: second }]) {
      assert.equal((await flux("vault-replace", { email: k.email, authKey: k.fluxKey, ...json })).status, 400, JSON.stringify(json));
    }
    const replaced = await flux("vault-replace", { email: k.email, authKey: k.fluxKey, dmVault: second, current: first });
    assert.deepEqual([replaced.status, replaced.body], [200, { epoch: 0 }]);
    const stale = await flux("vault-replace", { email: k.email, authKey: k.fluxKey, dmVault: third, current: first });
    assert.deepEqual([stale.status, stale.body.reason, stale.body.epoch], [409, "changed", 0], "a computer still holding the first vault loses");
    const stored = await row(k.id);
    assert.deepEqual([stored.dm_vault, stored.dm_vault_epoch], [second, 0]);
    assert.deepEqual((await flux("vault-status", { email: k.email })).body, { epoch: 0, vault: true, noPassword: false });
  });

  test("password: only the flux verifier from the new key, the web one cleared, the vault dropped, the epoch up by one", async () => {
    const k = await keyed();
    await flux("vault", { email: k.email, authKey: k.fluxKey, dmVault: await sealVault(randomBytes(32), k.unlockKey), epoch: 0 });
    const next = await credentialsFor(NEW_PASSWORD);
    // Whatever webKeyHash comes along (the app's, or one Flux's server chose), it is refused.
    for (const webKeyHash of [next.webKeyHash, (await credentialsFor("the server's own pick")).webKeyHash, null, ""]) {
      const slipped = await flux("password", { email: k.email, oldAuthKey: k.fluxKey, ...asFlux(next), webKeyHash });
      assert.deepEqual([slipped.status, slipped.body.reason], [400, "bad_request"], String(webKeyHash));
    }
    assert.equal((await flux("password", { email: k.email, oldAuthKey: k.fluxKey, ...asFlux(next), kdf: { alg: "argon2id", m: 4096, t: 3, p: 1 } })).status, 400);
    assert.equal((await flux("password", { email: k.email, oldAuthKey: k.webKey, ...asFlux(next) })).status, 401, "the webKey isn't Flux's");
    assert.ok((await row(k.id)).dm_vault, "nothing changed yet");

    const changed = await flux("password", { email: k.email, oldAuthKey: k.fluxKey, ...asFlux(next), dmVault: await sealVault(randomBytes(32), next.unlockKey) });
    assert.deepEqual([changed.status, changed.body], [200, { epoch: 1 }], changed.text);
    const stored = await row(k.id);
    assert.deepEqual([stored.dm_vault, stored.dm_vault_epoch, stored.kdf_salt], [null, 1, next.salt], "a dmVault sent along is ignored: the vault is dropped");
    assert.equal(stored.web_auth_key_hash, null, "athion.me's verifier is cleared");
    assert.match(stored.flux_auth_key_hash, /^scrypt\$/);
    assert.equal((await flux("confirm", { email: k.email, authKey: k.fluxKey })).status, 401, "the old password is gone");
    assert.deepEqual((await flux("confirm", { email: k.email, authKey: next.fluxKey })).body, { vault: { dmVault: null, epoch: 1 } });
    assert.equal((await call("/api/auth/login", { json: { login: k.email, authKey: k.webKey } })).status, 401, "nor the old one on athion.me");
    assert.equal((await call("/api/auth/login", { json: { login: k.email, authKey: next.webKey } })).status, 401, "the new webKey alone doesn't sign in on athion.me");
    // The changing computer makes the new vault at the new epoch at once.
    assert.deepEqual((await flux("vault", { email: k.email, authKey: next.fluxKey, dmVault: await sealVault(randomBytes(32), next.unlockKey), epoch: 1 })).body, { epoch: 1 });
  });

  test("after a password set in Flux, athion.me's sign-in proves it with the fluxKey and emails a link; the link, with the same password, finishes it once", async () => {
    const k = await keyed();
    const next = await credentialsFor(NEW_PASSWORD);
    await flux("password", { email: k.email, oldAuthKey: k.fluxKey, ...asFlux(next) });

    const noFlux = await call("/api/auth/login", { json: { login: k.email, authKey: next.webKey } });
    assert.deepEqual([noFlux.status, noFlux.body.error], [401, "Invalid email or password"]);
    const wrongFlux = await call("/api/auth/login", { json: { login: k.email, authKey: next.webKey, fluxKey: k.fluxKey } });
    assert.equal(wrongFlux.status, 401, "the old password's fluxKey");
    const sent = await call("/api/auth/login", { json: { login: k.email, authKey: next.webKey, fluxKey: next.fluxKey } });
    assert.deepEqual([sent.status, sent.body.reason], [202, "email_sent"], sent.text);
    assert.equal(sent.body.error, "You changed your password in Flux. We emailed you a link to finish signing in here.");
    assert.equal(cookieOf(sent), undefined, "not signed in");
    const links = await db.query("select key_hash, kdf_salt, expires_at from password_reset_tokens where user_id = $1 and purpose = 'web-key'", [k.id]);
    assert.equal(links.rowCount, 1);
    assert.deepEqual([links.rows[0].key_hash, links.rows[0].kdf_salt], [next.webKeyHash, next.salt], "bound to the webKey's SHA-256 and the account's salt");
    const minutes = (links.rows[0].expires_at.getTime() - Date.now()) / 60_000;
    assert.ok(minutes > 29.9 && minutes <= 30, `30 minutes (${minutes})`);

    // The emailed token isn't stored; the test gives the link a token of its own to open it with.
    const token = randomBytes(32).toString("base64url");
    await db.query("update password_reset_tokens set token_hash = $1 where user_id = $2 and purpose = 'web-key'", [hex(token), k.id]);
    assert.deepEqual((await call("/api/auth/web-key/check", { json: { token } })).body, { ok: true, email: k.email });
    assert.equal((await call("/api/auth/web-key/check", { json: { token }, origin: null })).status, 403);

    const mismatch = await call("/api/auth/web-key/confirm", { json: { token, authKey: (await credentialsFor("not the password")).webKey } });
    assert.deepEqual([mismatch.status, mismatch.body.reason], [401, "mismatch"]);
    assert.equal((await row(k.id)).web_auth_key_hash, null);
    const done = await call("/api/auth/web-key/confirm", { json: { token, authKey: next.webKey } });
    assert.deepEqual([done.status, done.body], [200, { ok: true }], done.text);
    assert.ok(cookieOf(done), "the browser is signed in");
    assert.match((await row(k.id)).web_auth_key_hash, /^scrypt\$/);
    assert.equal((await call("/api/auth/login", { json: { login: k.email, authKey: next.webKey } })).status, 200, "athion.me takes the password directly now");
    const again = await call("/api/auth/web-key/confirm", { json: { token, authKey: next.webKey } });
    assert.deepEqual([again.status, again.body.reason], [400, "gone"], "one use");
  });

  test("when the email doesn't arrive, the owner's command prints a fresh copy of the waiting link: the same binding, 30 minutes, once; the emailed copy stops working", async () => {
    const linkFor = (email: string) =>
      new Promise<{ code: number; out: string; err: string }>((resolve) => {
        execFile(
          process.execPath,
          ["--import", "tsx", "scripts/web-key-link.ts", email],
          { env: { ...process.env, DATABASE_URL: DB_URL, NEXT_PUBLIC_SITE_URL: BASE, NODE_ENV: "test" } },
          (error, out, err) => resolve({ code: error ? Number(error.code ?? 1) : 0, out, err }),
        );
      });
    const k = await keyed();
    const next = await credentialsFor(NEW_PASSWORD);
    await flux("password", { email: k.email, oldAuthKey: k.fluxKey, ...asFlux(next) });

    const early = await linkFor(k.email);
    assert.equal(early.code, 1);
    assert.match(early.err, /No sign-in is waiting/, "nothing to hand over before the member signs in on athion.me");

    assert.equal((await call("/api/auth/login", { json: { login: k.email, authKey: next.webKey, fluxKey: next.fluxKey } })).status, 202);
    // Stand-in for the emailed token (it isn't stored), to see that the printed copy replaces it.
    const emailed = randomBytes(32).toString("base64url");
    await db.query("update password_reset_tokens set token_hash = $1, expires_at = now() + interval '1 minute' where user_id = $2 and purpose = 'web-key'", [hex(emailed), k.id]);

    const printed = await linkFor(k.email);
    assert.equal(printed.code, 0, printed.err);
    const url = printed.out.trim().split("\n").at(-1)!;
    assert.ok(url.startsWith(`${BASE}/auth/finish-sign-in#t=`), url);
    const token = decodeURIComponent(url.slice(url.indexOf("#t=") + 3));
    assert.notEqual(token, emailed);
    const { rows: [asked] } = await db.query("select created_at from password_reset_tokens where user_id = $1 and purpose = 'web-key'", [k.id]);
    assert.ok(printed.out.includes(`at ${asked.created_at.toISOString()}`), `it says when the sign-in asked for the link: ${printed.out}`);
    assert.match(printed.out, new RegExp(`Give it only to ${k.email.replace(/[.]/g, "\\.")}, over a channel you trust, and only if they just signed in at that time`));

    const links = await db.query("select key_hash, kdf_salt, expires_at from password_reset_tokens where user_id = $1 and purpose = 'web-key'", [k.id]);
    assert.equal(links.rowCount, 1, "the same link, not a second one");
    assert.deepEqual([links.rows[0].key_hash, links.rows[0].kdf_salt], [next.webKeyHash, next.salt], "still bound to the webKey and salt");
    const minutes = (links.rows[0].expires_at.getTime() - Date.now()) / 60_000;
    assert.ok(minutes > 29.5 && minutes <= 30, `30 minutes from now (${minutes})`);

    assert.deepEqual((await call("/api/auth/web-key/check", { json: { token: emailed } })).body.reason, "gone", "the emailed copy stops working");
    const mismatch = await call("/api/auth/web-key/confirm", { json: { token, authKey: (await credentialsFor("not the password")).webKey } });
    assert.deepEqual([mismatch.status, mismatch.body.reason], [401, "mismatch"], "the printed link alone signs nobody in");
    const done = await call("/api/auth/web-key/confirm", { json: { token, authKey: next.webKey } });
    assert.deepEqual([done.status, done.body], [200, { ok: true }], done.text);
    assert.equal((await call("/api/auth/web-key/confirm", { json: { token, authKey: next.webKey } })).body.reason, "gone", "once");

    const finished = await linkFor(k.email);
    assert.deepEqual([finished.code, /doesn't need this/.test(finished.err)], [1, true], "a finished account needs none");
    const unknown = await linkFor(`nobody-${run}@example.test`);
    assert.deepEqual([unknown.code, /No account has the email/.test(unknown.err)], [1, true]);
  });

  test("a finishing link Flux's server asked for with a webKey of its own does nothing for the member's password; an old or expired one does nothing at all", async () => {
    const k = await keyed();
    const next = await credentialsFor(NEW_PASSWORD);
    await flux("password", { email: k.email, oldAuthKey: k.fluxKey, ...asFlux(next) });
    // Flux's server holds next.fluxKey (it relayed it) and picks its own webKey.
    const serversOwn = await credentialsFor("the server's own pick");
    assert.equal((await call("/api/auth/login", { json: { login: k.email, authKey: serversOwn.webKey, fluxKey: next.fluxKey } })).status, 202);
    const token = randomBytes(32).toString("base64url");
    await db.query("update password_reset_tokens set token_hash = $1 where user_id = $2 and purpose = 'web-key'", [hex(token), k.id]);
    // The member opens the link and types the password: it isn't what the link was asked for with.
    const member = await call("/api/auth/web-key/confirm", { json: { token, authKey: next.webKey } });
    assert.deepEqual([member.status, member.body.reason], [401, "mismatch"]);
    assert.equal((await row(k.id)).web_auth_key_hash, null, "the server's webKey was never set");
    assert.equal((await call("/api/auth/login", { json: { login: k.email, authKey: serversOwn.webKey } })).status, 401);

    // Expired.
    await db.query("update password_reset_tokens set expires_at = now() - interval '1 second' where user_id = $1 and purpose = 'web-key'", [k.id]);
    assert.equal((await call("/api/auth/web-key/check", { json: { token } })).status, 400);
    // A password set since the link was sent voids it, even unexpired.
    assert.equal((await call("/api/auth/login", { json: { login: k.email, authKey: next.webKey, fluxKey: next.fluxKey } })).status, 202);
    const token2 = randomBytes(32).toString("base64url");
    await db.query("update password_reset_tokens set token_hash = $1 where user_id = $2 and purpose = 'web-key'", [hex(token2), k.id]);
    const third = await credentialsFor("a third password altogether");
    await flux("password", { email: k.email, oldAuthKey: next.fluxKey, ...asFlux(third) });
    const stale = await call("/api/auth/web-key/confirm", { json: { token: token2, authKey: next.webKey } });
    assert.deepEqual([stale.status, stale.body.reason], [400, "gone"]);
  });

  test("a reset by email, or a new setup code at the door, drops the vault and moves the epoch on", async () => {
    const k = await keyed();
    await flux("vault", { email: k.email, authKey: k.fluxKey, dmVault: await sealVault(randomBytes(32), k.unlockKey), epoch: 0 });
    const token = randomBytes(32).toString("base64url");
    await db.query("insert into password_reset_tokens (user_id, token_hash, expires_at) values ($1, $2, now() + interval '1 hour')", [
      k.id,
      createHash("sha256").update(token).digest("hex"),
    ]);
    const reset = await credentialsFor(NEW_PASSWORD);
    assert.equal((await call("/api/auth/reset-password/confirm", { json: { token, ...asWeb(reset) } })).status, 200);
    assert.deepEqual((await flux("login", { login: k.email, authKey: reset.fluxKey })).body.vault, { dmVault: null, epoch: 1 });
    const stale = await flux("vault", { email: k.email, authKey: reset.fluxKey, dmVault: await sealVault(randomBytes(32), reset.unlockKey), epoch: 0 });
    assert.deepEqual([stale.status, stale.body.reason, stale.body.epoch], [409, "epoch", 1], "a vault made before the reset isn't stored");
  });

  test("first-password: the credential, whose SHA-256 is that account's commitment, once; then the commitment is gone", async () => {
    const u = who();
    const { rows: [m] } = await db.query<{ id: string }>("insert into users (email, username, display_name) values ($1, $2, 'Quinn') returning id", [u.email, u.username]);
    const other = await keyed();
    const credential = hex(randomBytes(32).toString("hex"));
    const commitment = hex(credential);
    await db.query("insert into password_reset_tokens (user_id, token_hash, purpose, expires_at) values ($1, $2, 'first-password', now() + interval '30 days')", [m.id, commitment]);
    const c = await credentialsFor(PASSWORD);
    const email = u.email;

    assert.equal((await flux("first-password", { email, passwordToken: commitment, ...asFlux(c) })).status, 410, "the commitment itself is no credential");
    assert.equal((await flux("first-password", { email, passwordToken: credential.slice(0, 63), ...asFlux(c) })).status, 410);
    assert.equal((await flux("first-password", { email, passwordToken: credential, ...asFlux(c), webKeyHash: c.webKeyHash })).status, 400, "a webKeyHash is refused");
    for (const someone of [undefined, other.email, `nobody-${run}@example.test`, u.username]) {
      const refused = await flux("first-password", { email: someone, passwordToken: credential, ...asFlux(c) });
      assert.deepEqual([refused.status, refused.body.reason], [410, "invalid"], String(someone));
    }
    assert.equal((await db.query("select 1 from password_reset_tokens where token_hash = $1", [commitment])).rowCount, 1, "left as it was");

    const chosen = await flux("first-password", { email: ` ${email.toUpperCase()} `, passwordToken: credential, ...asFlux(c) });
    assert.deepEqual([chosen.status, chosen.body], [200, { member: { id: m.id, email, displayName: "Quinn", username: u.username } }]);
    assert.equal((await db.query("select 1 from password_reset_tokens where token_hash = $1", [commitment])).rowCount, 0, "used: deleted");
    const stored = await row(m.id);
    assert.deepEqual([stored.kdf_salt, stored.password_hash, stored.dm_vault_epoch], [c.salt, null, 0], "a first password drops nothing");
    assert.equal((await flux("login", { login: email, authKey: c.fluxKey })).status, 200);
    assert.equal((await call("/api/auth/login", { json: { login: email, authKey: c.webKey } })).status, 401, "athion.me has no key for it yet");
    assert.equal((await call("/api/auth/login", { json: { login: email, authKey: c.webKey, fluxKey: c.fluxKey } })).status, 202, "its first sign-in there finishes by email");
    assert.equal((await row(m.id)).web_auth_key_hash, null);
    const again = await flux("first-password", { email, passwordToken: credential, ...asFlux(await credentialsFor(NEW_PASSWORD)) });
    assert.deepEqual([again.status, again.body.reason], [410, "invalid"]);

    const credential2 = hex(randomBytes(32).toString("hex"));
    await db.query("insert into password_reset_tokens (user_id, token_hash, purpose, expires_at) values ($1, $2, 'first-password', now() + interval '30 days')", [m.id, hex(credential2)]);
    const has = await flux("first-password", { email, passwordToken: credential2, ...asFlux(await credentialsFor(NEW_PASSWORD)) });
    assert.deepEqual([has.status, has.body.reason], [409, "has_password"]);
  });

  test("vault-status: the epoch and whether a vault is stored; an unknown email looks like an account with a password that never had one", async () => {
    const k = await keyed();
    assert.deepEqual((await flux("vault-status", { email: k.email })).body, { epoch: 0, vault: false, noPassword: false });
    await flux("vault", { email: k.email, authKey: k.fluxKey, dmVault: await sealVault(randomBytes(32), k.unlockKey), epoch: 0 });
    assert.deepEqual((await flux("vault-status", { email: ` ${k.email.toUpperCase()} ` })).body, { epoch: 0, vault: true, noPassword: false });
    await flux("password", { email: k.email, oldAuthKey: k.fluxKey, ...asFlux(await credentialsFor(NEW_PASSWORD)) });
    assert.deepEqual((await flux("vault-status", { email: k.email })).body, { epoch: 1, vault: false, noPassword: false }, "after a password change");
    const unknown = await flux("vault-status", { email: `nobody-${run}@example.test` });
    assert.deepEqual([unknown.status, unknown.body], [200, { epoch: 0, vault: false, noPassword: false }]);
    assert.equal((await flux("vault-status", { email: k.username })).status, 400);
  });

  test("vault-status says when the account has no password at all, and only then: not for one from before, nor once one is chosen", async () => {
    const u = who();
    const { rows: [m] } = await db.query<{ id: string }>("insert into users (email, username, display_name) values ($1, $2, 'Kernevski') returning id", [u.email, u.username]);
    assert.deepEqual((await flux("vault-status", { email: u.email })).body, { epoch: 0, vault: false, noPassword: true });
    const l = who();
    await insertLegacy(db, { ...l, password: PASSWORD });
    assert.equal((await flux("vault-status", { email: l.email })).body.noPassword, false, "a bcrypt password from before is a password");
    const credential = hex(randomBytes(32).toString("hex"));
    await db.query("insert into password_reset_tokens (user_id, token_hash, purpose, expires_at) values ($1, $2, 'first-password', now() + interval '30 days')", [m.id, hex(credential)]);
    assert.equal((await flux("first-password", { email: u.email, passwordToken: credential, ...asFlux(await credentialsFor(PASSWORD)) })).status, 200);
    assert.deepEqual((await flux("vault-status", { email: u.email })).body, { epoch: 0, vault: false, noPassword: false });
  });

  test("a keyholder's or an address's wrong keys don't hold off another keyholder's confirm; right keys count nothing", async () => {
    const k = await keyed();
    const stolenDevice = newSession();
    const ownerDevice = newSession();
    const owner = newSession();
    const wrong = await wrongKey();
    // A stolen sealed computer: whatever sessions are minted on it, it is one device, 10 wrong keys.
    for (let i = 0; i < 10; i++) {
      assert.equal((await flux("confirm", { email: k.email, authKey: wrong, sealed: true, device: stolenDevice })).status, 401, `bogus confirm ${i + 1}`);
    }
    const heldOff = await flux("confirm", { email: k.email, authKey: k.fluxKey, sealed: true, device: stolenDevice });
    assert.deepEqual([heldOff.status, heldOff.body.reason], [429, "busy"], "the stolen computer is held off, in a fresh session too");
    assert.equal((await flux("confirm", { email: k.email, authKey: k.fluxKey, session: owner, sealed: true, device: ownerDevice })).status, 200, "the owner's own computer confirms");

    // One address's wrong keys, across sessions, hold off only that address.
    const address = `198.51.100.${n}-${run}`;
    for (let i = 0; i < 10; i++) await flux("confirm", { email: k.email, authKey: wrong, clientAddress: address });
    assert.equal((await flux("confirm", { email: k.email, authKey: k.fluxKey, clientAddress: address, session: owner, sealed: true, device: ownerDevice })).status, 429);
    assert.equal((await flux("confirm", { email: k.email, authKey: k.fluxKey, session: owner, sealed: true, device: ownerDevice })).status, 200, "from another address");

    // The owner's right keys, however many, never fill the device's failures.
    for (let i = 0; i < 30; i++) {
      assert.equal((await flux("confirm", { email: k.email, authKey: k.fluxKey, session: owner, sealed: true, device: ownerDevice })).status, 200, `right ${i + 1}`);
    }
  });

  test("an IPv6 member address counts by its /64", async () => {
    const k = await keyed();
    const prefix = `2001:db8:${(n + 0x100).toString(16)}:${Number.parseInt(run.slice(0, 4), 16).toString(16)}`;
    for (let i = 0; i < 10; i++) {
      assert.equal((await flux("confirm", { email: k.email, authKey: k.fluxKey, clientAddress: `${prefix}::${(i + 1).toString(16)}` })).status, 200);
    }
    const sameNet = await flux("confirm", { email: k.email, authKey: k.fluxKey, clientAddress: `${prefix}:ffff:ffff:ffff:ffff` });
    assert.deepEqual([sameNet.status, sameNet.body.reason], [429, "busy"], "another address of the same /64");
  });

  test("25 wrong sign-ins from three addresses, by anyone who knows the email, hold off only those addresses: the owner's new computer and a fresh sign-in go on", async () => {
    const k = await keyed();
    const wrong = await wrongKey();
    const attackers = [`203.0.113.${n}-a-${run}`, `203.0.113.${n}-b-${run}`, `203.0.113.${n}-c-${run}`];
    for (let i = 0; i < 25; i++) {
      assert.equal((await flux("login", { login: k.email, authKey: wrong, clientAddress: attackers[Math.floor(i / 10)] })).status, 401);
    }
    // While the shared bucket is full, an address that guessed wrong waits, even with the right key.
    const again = await flux("login", { login: k.email, authKey: k.fluxKey, clientAddress: attackers[2] });
    assert.deepEqual([again.status, again.body.reason], [429, "busy"]);
    assert.ok(Number(again.headers.get("retry-after")) > 0);
    // A fresh address gets its check: the owner signs in, and her new computer (signed in, not yet
    // sealed or proven) confirms its password.
    assert.equal((await flux("login", { login: k.email, authKey: k.fluxKey })).status, 200, "a fresh address signs in");
    assert.equal((await flux("confirm", { email: k.email, authKey: k.fluxKey })).status, 200, "an unsealed computer from a fresh address");
    assert.equal((await flux("confirm", { email: k.email, authKey: k.fluxKey, sealed: true, device: newSession() })).status, 200, "a sealed one");
    assert.equal((await flux("confirm", { email: k.email, authKey: k.fluxKey, proven: true })).status, 200, "a proven one");
    // A fresh address that guesses wrong gets that one guess, then waits.
    const fresh = `203.0.113.${n}-d-${run}`;
    assert.equal((await flux("login", { login: k.email, authKey: wrong, clientAddress: fresh })).status, 401);
    assert.equal((await flux("login", { login: k.email, authKey: k.fluxKey, clientAddress: fresh })).status, 429);
    assert.equal((await call("/api/auth/login", { json: { login: k.email, authKey: k.webKey } })).status, 200, "athion.me counts apart");
  });

  test("a session that proved the password has its own 10 wrong keys; others aren't held off by them", async () => {
    const k = await keyed();
    const wrong = await wrongKey();
    const proven = newSession();
    for (let i = 0; i < 10; i++) assert.equal((await flux("confirm", { email: k.email, authKey: wrong, session: proven, proven: true })).status, 401);
    assert.deepEqual((await flux("confirm", { email: k.email, authKey: k.fluxKey, session: proven, proven: true })).body.reason, "busy");
    assert.equal((await flux("confirm", { email: k.email, authKey: k.fluxKey, proven: true })).status, 200, "another proven session");
    assert.equal((await flux("confirm", { email: k.email, authKey: k.fluxKey })).status, 200, "an unproven one: the shared bucket isn't touched");
    assert.equal((await flux("login", { login: k.email, authKey: k.fluxKey })).status, 200, "nor sign-in");
  });

  test("sealed and proven must be true or false; device must be 43 characters of base64url, sent only with sealed: true", async () => {
    const k = await keyed();
    for (const extra of [{ sealed: "yes" }, { sealed: 1 }, { sealed: null }, { proven: "true" }, { proven: 0 }, { sealed: true, device: "short" }, { sealed: true, device: 7 }, { device: newSession() }, { sealed: false, device: newSession() }]) {
      const res = await flux("confirm", { email: k.email, authKey: k.fluxKey, ...extra });
      assert.deepEqual([res.status, res.body.reason], [400, "bad_request"], JSON.stringify(extra));
    }
    assert.equal((await flux("confirm", { email: k.email, authKey: k.fluxKey, sealed: true, device: newSession(), proven: true })).status, 200);
  });

  test("a stolen computer and ten it wrote in, 10 wrong keys each: past the account's soft 50 each that guessed wrong waits, and the owner's Mac, never seen to pass, still confirms", async () => {
    const k = await keyed();
    const wrong = await wrongKey();
    const planted = Array.from({ length: 11 }, () => newSession());
    let checked = 0;
    for (const device of planted) {
      for (let i = 0; i < 10; i++) {
        const res = await flux("confirm", { email: k.email, authKey: wrong, sealed: true, device });
        if (res.status === 401) checked++;
        else assert.deepEqual([res.status, res.body.reason], [429, "busy"]);
      }
    }
    assert.equal(checked, 50 + 6, "five take their 10 and fill the soft 50; each of the other six gets one");
    const again = await flux("confirm", { email: k.email, authKey: k.fluxKey, sealed: true, device: planted[5] });
    assert.deepEqual([again.status, again.body.reason], [429, "busy"], "a computer that guessed wrong waits, even with the right key");
    const mac = await flux("confirm", { email: k.email, authKey: k.fluxKey, sealed: true, device: newSession() });
    assert.equal(mac.status, 200, `the owner's Mac confirms removing the stolen computer (${mac.text})`);
    assert.equal((await flux("login", { login: k.email, authKey: k.fluxKey })).status, 200, "sign-in counts apart from keyholders");
  });

  test("invented sealed computers stop at the account's hard 100; a computer or session Athion has seen pass still confirms, and is held only by its own 10", async () => {
    const k = await keyed();
    const wrong = await wrongKey();
    const mac = newSession();
    const phone = newSession();
    assert.equal((await flux("confirm", { email: k.email, authKey: k.fluxKey, sealed: true, device: mac })).status, 200, "the Mac passes once");
    assert.equal((await flux("confirm", { email: k.email, authKey: k.fluxKey, session: phone, proven: true })).status, 200, "and the phone's session");
    let checked = 0;
    for (let i = 0; i < 110; i++) {
      const res = await flux("confirm", { email: k.email, authKey: wrong, sealed: true, device: newSession() });
      if (res.status === 401) checked++;
      else assert.deepEqual([res.status, res.body.reason], [429, "busy"]);
    }
    assert.equal(checked, 100, "wrong keys checked from invented computers");
    const unseen = await flux("confirm", { email: k.email, authKey: k.fluxKey, sealed: true, device: newSession() });
    assert.deepEqual([unseen.status, unseen.body.reason], [429, "busy"], "a computer never seen to pass waits, even with the right key");
    assert.equal((await flux("confirm", { email: k.email, authKey: k.fluxKey, proven: true })).status, 429, "and so does a proven session never seen to pass");
    assert.equal((await flux("confirm", { email: k.email, authKey: k.fluxKey, sealed: true, device: mac })).status, 200, "the Mac, in a new session");
    assert.equal((await flux("confirm", { email: k.email, authKey: k.fluxKey, session: phone, proven: true })).status, 200, "the phone's session");
    assert.equal((await flux("login", { login: k.email, authKey: k.fluxKey })).status, 200, "sign-in counts apart from keyholders");
    for (let i = 0; i < 10; i++) assert.equal((await flux("confirm", { email: k.email, authKey: wrong, sealed: true, device: mac })).status, 401);
    assert.equal((await flux("confirm", { email: k.email, authKey: k.fluxKey, sealed: true, device: mac })).status, 429, "the Mac's own 10 still hold it");
  });

  test("one IPv6 /48 gets a tenth of Flux's password-check ceiling (60 a minute); another /48 goes on", async () => {
    const k = await keyed();
    const net = `2001:db8:${(0xa000 + n).toString(16)}`;
    for (let i = 0; i < 60; i++) {
      const res = await flux("confirm", { email: k.email, authKey: k.fluxKey, clientAddress: `${net}:${i.toString(16)}::1`, sealed: true });
      assert.equal(res.status, 200, `/64 number ${i + 1}`);
    }
    const full = await flux("confirm", { email: k.email, authKey: k.fluxKey, clientAddress: `${net}:ffff::1`, sealed: true });
    assert.deepEqual([full.status, full.body.reason], [429, "busy"], "the /48's share is used up");
    assert.equal((await flux("confirm", { email: k.email, authKey: k.fluxKey, clientAddress: `2001:db8:${(0xb000 + n).toString(16)}:1::1`, sealed: true })).status, 200, "another /48");
  });

  // The one-time upgrade through Flux (../upgrade): an account from before moves over as its member
  // signs in to Flux, with the same password.
  const legacy = async () => {
    const l = who();
    return { ...l, ...(await insertLegacy(db, { ...l, password: PASSWORD, displayName: "Riley" })) };
  };
  /** What the app sends for an account from before: the password as typed, and keys it derived from it with a fresh salt. */
  const upgradeBody = async (password: string, typed = password) => {
    const c = await credentialsFor(password);
    return { body: { password: typed, salt: c.salt, kdf: c.kdf, authKey: c.fluxKey, webKeyHash: c.webKeyHash }, keys: c };
  };
  const events = async (id: string) =>
    (await db.query("select kind, detail from member_events where user_id = $1 order by id", [id])).rows.map((r) => `${r.kind}:${r.detail}`);

  test("upgrade: an account from before moves over with the password it has; that same password then signs in to Flux and to athion.me", async () => {
    const l = await legacy();
    const asked = await flux("login", { login: l.email, authKey: (await keysFor(l.email, PASSWORD, "/api/auth/flux/prelogin", bearer)).fluxKey });
    assert.deepEqual([asked.status, asked.body.reason], [409, "upgrade"]);

    const { body, keys } = await upgradeBody(PASSWORD);
    const moved = await flux("upgrade", { login: l.username, ...body });
    assert.deepEqual(
      [moved.status, moved.body],
      [200, { member: { id: l.id, email: l.email, displayName: "Riley", username: l.username }, vault: { dmVault: null, epoch: 1 } }],
      moved.text,
    );
    const after = await row(l.id);
    assert.equal(after.password_hash, null, "bcrypt is forgotten");
    assert.equal(after.kdf_salt, keys.salt);
    assert.match(after.web_auth_key_hash, /^scrypt\$32768\$8\$1\$/, "athion.me's verifier is set too");
    assert.match(after.flux_auth_key_hash, /^scrypt\$32768\$8\$1\$/);
    assert.deepEqual([after.dm_vault, after.dm_vault_epoch], [null, 1], "the vault is dropped (there was none) and the epoch moves on");
    assert.deepEqual(await events(l.id), ["upgraded:flux"]);

    // The same password, from now on through its keys only: Flux's sign-in, and athion.me's.
    const flux2 = await flux("login", { login: l.email, authKey: (await keysFor(l.email, PASSWORD, "/api/auth/flux/prelogin", bearer)).fluxKey });
    assert.deepEqual([flux2.status, flux2.body.vault], [200, { dmVault: null, epoch: 1 }]);
    const web = await call("/api/auth/login", { json: { login: l.email, authKey: (await keysFor(l.email, PASSWORD)).webKey } });
    assert.equal(web.status, 200, web.text);
    assert.ok(cookieOf(web));

    // Upgraded already: refused as a wrong password would be, and nothing changes.
    const again = await flux("upgrade", { login: l.email, ...(await upgradeBody(PASSWORD)).body });
    assert.deepEqual([again.status, again.body], [401, { error: "Invalid email or password", reason: "invalid" }]);
    assert.equal((await row(l.id)).kdf_salt, keys.salt);
  });

  test("upgrade: a wrong password, a login with no account, an account with no password or a keyed one, and a malformed body change nothing", async () => {
    const l = await legacy();
    const wrong = await flux("upgrade", { login: l.email, ...(await upgradeBody(NEW_PASSWORD)).body });
    assert.deepEqual([wrong.status, wrong.body], [401, { error: "Invalid email or password", reason: "invalid" }], "keys and password of another password");
    const mismatched = await flux("upgrade", { login: l.email, ...(await upgradeBody(PASSWORD, "not it at all")).body });
    assert.equal(mismatched.status, 401, "the right password's keys with a wrong password");
    assert.ok((await row(l.id)).password_hash, "still from before");

    const { body } = await upgradeBody(PASSWORD);
    assert.equal((await flux("upgrade", { login: `nobody-${run}@example.test`, ...body })).status, 401);
    const none = who();
    await db.query("insert into users (email, username) values ($1, $2)", [none.email, none.username]);
    assert.equal((await flux("upgrade", { login: none.email, ...body })).status, 401, "an account with no password chooses one, it doesn't upgrade");
    const k = await keyed();
    assert.equal((await flux("upgrade", { login: k.email, ...(await upgradeBody(PASSWORD)).body })).status, 401, "a keyed account");
    assert.equal((await row(k.id)).kdf_salt, k.salt);

    for (const [what, change] of [
      ["no password", { password: undefined }],
      ["an empty password", { password: "" }],
      ["a password that isn't text", { password: 42 }],
      ["a password longer than any", { password: "x".repeat(1025) }],
      ["no webKeyHash", { webKeyHash: undefined }],
      ["a webKeyHash that isn't one", { webKeyHash: "short" }],
      ["an authKey that isn't one", { authKey: "short" }],
      ["parameters below the floor", { kdf: { alg: "argon2id", m: 8192, t: 3, p: 1 } }],
      ["no login", { login: undefined }],
    ] as const) {
      const res = await flux("upgrade", { login: l.email, ...body, ...change });
      assert.deepEqual([res.status, res.body.reason], [400, "bad_request"], what);
    }
    assert.ok((await row(l.id)).password_hash, "still from before");
    assert.deepEqual(await events(l.id), []);
  });

  test("upgrade from a signed-in Flux session names the account by email and the session, as confirm does", async () => {
    const l = await legacy();
    const { body } = await upgradeBody(PASSWORD);
    assert.equal((await flux("upgrade", { email: l.email, ...body, session: undefined })).status, 400, "the session is required");
    assert.equal((await flux("upgrade", { email: l.username, ...body })).status, 400, "an email, as Flux provisions by");
    const moved = await flux("upgrade", { email: l.email, ...body, proven: true });
    assert.deepEqual([moved.status, moved.body.member?.email, moved.body.vault], [200, l.email, { dmVault: null, epoch: 1 }], moved.text);
  });

  test("upgrade counts as a sign-in: the member address's 10, and a wrong password in the account's failures", async () => {
    const l = await legacy();
    const { body } = await upgradeBody(PASSWORD);
    const here = `198.51.100.${n}-${run}`;
    const fluxKey = (await keysFor(l.email, PASSWORD, "/api/auth/flux/prelogin", bearer)).fluxKey;
    for (let i = 0; i < 5; i++) assert.equal((await flux("login", { login: l.email, authKey: fluxKey, clientAddress: here })).status, 409);
    for (let i = 0; i < 5; i++) assert.equal((await flux("upgrade", { login: l.email, ...body, password: "not it", clientAddress: here })).status, 401);
    const held = await flux("upgrade", { login: l.email, ...body, clientAddress: here });
    assert.deepEqual([held.status, held.body.reason], [429, "busy"], "sign-ins and upgrades share the address's 10");

    // 25 wrong passwords in all fill the account's shared bucket: an address that guessed wrong
    // waits, even with the right password; a fresh one gets its check and moves the account over.
    const others = [`198.51.100.${n}-b-${run}`, `198.51.100.${n}-c-${run}`];
    for (let i = 0; i < 20; i++) {
      assert.equal((await flux("upgrade", { login: l.email, ...body, password: "not it", clientAddress: others[Math.floor(i / 10)] })).status, 401);
    }
    const third = `198.51.100.${n}-d-${run}`;
    assert.equal((await flux("upgrade", { login: l.email, ...body, password: "not it", clientAddress: third })).status, 401);
    const waits = await flux("upgrade", { login: l.email, ...body, clientAddress: third });
    assert.deepEqual([waits.status, waits.body.reason], [429, "busy"], "an address that guessed wrong waits while the bucket is full");
    assert.ok((await row(l.id)).password_hash, "still from before");
    assert.equal((await flux("upgrade", { login: l.email, ...body })).status, 200, "a fresh address moves it over");
  });
});
