// Re-auth codes end to end: a running Athion (next dev is fine) and the database it uses.
// Both must be throwaway; the tests add members and codes and delete them afterwards. The
// server runs with IDE_APP_SECRET_FLUX set, and the tests are given the same value:
//
//   ATHION_TEST_URL=http://127.0.0.1:4850 \
//   ATHION_TEST_DATABASE_URL=postgres://athion@127.0.0.1:4851/athion_test \
//   ATHION_TEST_APP_SECRET=<the server's IDE_APP_SECRET_FLUX> \
//   node --import tsx --test src/app/api/auth/ide/reauth.test.ts
//
// Skipped unless all three are set, and refused unless the database is on this machine.

import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, describe, test } from "node:test";
import pg from "pg";
import { authKeyFor, insertKeyed, signIn } from "../test-support";

const BASE = process.env.ATHION_TEST_URL ?? "";
const DB_URL = process.env.ATHION_TEST_DATABASE_URL ?? "";
/** Flux's secret, as the server under test has it in IDE_APP_SECRET_FLUX. */
const APP_SECRET = process.env.ATHION_TEST_APP_SECRET ?? "";
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
const skip =
  !BASE || !DB_URL || !APP_SECRET
    ? "set ATHION_TEST_URL, ATHION_TEST_DATABASE_URL and ATHION_TEST_APP_SECRET to run"
    : !LOCAL_HOSTS.has(new URL(DB_URL).hostname)
      ? "ATHION_TEST_DATABASE_URL must point at a database on this machine"
      : false;

const run = randomBytes(4).toString("hex");
const PASSWORD = "correct horse battery staple";
let requests = 0;

type Member = { id: string; email: string; cookie: string };
type Reply = { status: number; body: any; text: string; headers: Headers };

/**
 * One request to Athion. Each comes from its own address (X-Forwarded-For, which Caddy
 * sets in production) so the per-address password limit only trips where a test means it to.
 */
async function call(
  path: string,
  init: { method?: string; json?: unknown; raw?: string; cookie?: string; ip?: string; headers?: Record<string, string> } = {},
): Promise<Reply> {
  const headers: Record<string, string> = { "x-forwarded-for": init.ip ?? `test-${run}-${++requests}`, ...init.headers };
  if (init.cookie) headers.cookie = init.cookie;
  if (init.json !== undefined || init.raw !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(BASE + path, {
    method: init.method ?? (init.json !== undefined || init.raw !== undefined ? "POST" : "GET"),
    headers,
    body: init.raw ?? (init.json === undefined ? undefined : JSON.stringify(init.json)),
    redirect: "manual",
  });
  const text = await res.text();
  let body: any = null;
  try {
    body = JSON.parse(text);
  } catch {
    // an HTML page
  }
  return { status: res.status, body, text, headers: res.headers };
}

/** A page's HTML without the markers React puts between adjacent pieces of text. */
const visible = (html: string) => html.replace(/<!-- -->/g, "");

describe("re-auth codes", { skip }, () => {
  let db: pg.Pool;
  let member: Member;
  let other: Member;
  const codes: string[] = [];

  async function addMember(tag: string): Promise<Member> {
    const email = `reauth-${tag}-${run}@example.test`;
    const made = await insertKeyed(db, { email, username: `reauth-${tag}-${run}`, password: PASSWORD, displayName: `Test ${tag}` });
    const cookie = await signIn(email, PASSWORD);
    assert.ok(cookie, "sign-in sets the session cookie");
    emailOf.set(cookie, email);
    return { id: made.id, email, cookie };
  }

  /** The signed-in account's email, by its session cookie: the page derives with that account's salt. */
  const emailOf = new Map<string, string>();
  /** authKeys by login and password: the salt for a login is stable, and Argon2id is slow. */
  const keys = new Map<string, Promise<string>>();
  const keyFor = (login: string, password: string) => {
    const k = `${login.trim().toLowerCase()}\n${password}`;
    if (!keys.has(k)) keys.set(k, authKeyFor(login, password));
    return keys.get(k)!;
  };

  /** Starts a code; `authorization` is the header Flux's server would send, `ip` the address it comes from. */
  async function initiate(json?: unknown, authorization?: string, ip?: string): Promise<Reply> {
    const headers = authorization === undefined ? undefined : { authorization };
    const res = await call("/api/auth/ide/initiate", json === undefined ? { method: "POST", headers, ip } : { json, headers, ip });
    if (res.status === 200) codes.push(res.body.code);
    return res;
  }

  const bearer = `Bearer ${APP_SECRET}`;

  /** A re-auth code as Flux's server starts one: with its secret. */
  async function reauthCode(action = "remove"): Promise<string> {
    const res = await initiate({ reauth: { app: "flux", action } }, bearer);
    assert.equal(res.status, 200, res.text);
    return res.body.code;
  }

  const row = async (code: string) =>
    (
      await db.query(
        "select user_id, reauth_app, reauth_action, reauth_attempts, reauthenticated_at, used_at from ide_auth_codes where code = $1",
        [code],
      )
    ).rows[0];

  const countCodes = async () => Number((await db.query("select count(*) from ide_auth_codes")).rows[0].count);

  /** Confirms as the page does: the authKey `password` derives for the signed-in account, or for `email`. */
  const confirm = async (code: string, password: string, who: { cookie?: string; email?: string; ip?: string }) => {
    const authKey = await keyFor(who.email ?? (who.cookie ? emailOf.get(who.cookie)! : "nobody@example.test"), password);
    return call("/api/auth/ide/reauth", {
      json: who.email ? { code, authKey, email: who.email } : { code, authKey },
      cookie: who.cookie,
      ip: who.ip,
    });
  };

  /** Polls as Flux's server does (with its secret), or as anyone else (`authorization: null`). */
  const poll = (code: string, authorization: string | null = bearer) =>
    call("/api/auth/ide/poll", { json: { code }, headers: authorization === null ? undefined : { authorization } });

  before(async () => {
    db = new pg.Pool({ connectionString: DB_URL });
    member = await addMember("a");
    other = await addMember("b");
  });

  after(async () => {
    if (!db) return;
    if (codes.length) await db.query("delete from ide_auth_codes where code = any($1)", [codes]);
    await db.query("delete from users where email like $1", [`reauth-%-${run}@example.test`]);
    await db.end();
  });

  test("Flux's server starts a re-auth code with its secret; the code stores app and action, and the page names them", async () => {
    const res = await initiate({ reauth: { app: "flux", action: "remove" } }, bearer);
    assert.equal(res.status, 200, res.text);
    assert.match(res.body.code, /^[0-9a-f]{64}$/);
    assert.ok(!Number.isNaN(Date.parse(res.body.expiresAt)));
    assert.deepEqual(res.body.reauth, { app: "flux", action: "remove" });
    assert.deepEqual(await row(res.body.code), {
      user_id: null,
      reauth_app: "flux",
      reauth_action: "remove",
      reauth_attempts: 0,
      reauthenticated_at: null,
      used_at: null,
    });

    const page = await call(`/auth/ide-login?code=${res.body.code}&app=flux`, { cookie: member.cookie });
    assert.equal(page.status, 200);
    const html = visible(page.text);
    assert.match(html, /Flux wants to confirm it(&#x27;|')s you to remove a computer\./);
    assert.ok(html.includes(`Signed in as Test a (${member.email})`), "names the account");
    assert.ok(html.includes('type="password"'), "asks for the password");
    assert.match(html, /<title>Confirm it(&#x27;|')s you \| Athion<\/title>/);

    const signedOut = await call(`/auth/ide-login?code=${res.body.code}&app=flux`);
    assert.ok(signedOut.text.includes('type="email"') && signedOut.text.includes('type="password"'), "asks for both");

    const plain = await initiate();
    assert.equal(plain.status, 200);
    assert.deepEqual(Object.keys(plain.body).sort(), ["code", "expiresAt"]);
    assert.deepEqual(await row(plain.body.code), {
      user_id: null,
      reauth_app: null,
      reauth_action: null,
      reauth_attempts: 0,
      reauthenticated_at: null,
      used_at: null,
    });
  });

  test("the page takes the app and its words from Athion's list, whatever the link says", async () => {
    const words = { setup: "set up your encryption key", "start-over": "start over with a new encryption key", remove: "remove a computer" };
    for (const [action, phrase] of Object.entries(words)) {
      const code = await reauthCode(action);
      for (const app of ["&app=flux", "", "&app=evil", "&app=Totally%20Legit%20Bank", "&app=__proto__"]) {
        const page = await call(`/auth/ide-login?code=${code}${app}`, { cookie: member.cookie });
        assert.equal(page.status, 200, `${action} ${app}`);
        const html = visible(page.text).replace(/&#x27;/g, "'");
        assert.ok(html.includes(`Flux wants to confirm it's you to ${phrase}.`), `${action} ${app}`);
        assert.ok(!/(evil|Legit Bank|an Athion app|__proto__) wants/i.test(html), `nothing from the link (${app})`);
      }
    }
  });

  test("only Flux's server starts one: no secret, a wrong one, another scheme, an unknown app or action, or a free phrase is refused, and nothing is stored", async () => {
    const before = await countCodes();
    const remove = { reauth: { app: "flux", action: "remove" } };
    for (const authorization of [undefined, "", "Bearer", `Bearer ${APP_SECRET.slice(1)}`, `Bearer ${APP_SECRET}x`, `Basic ${APP_SECRET}`, APP_SECRET]) {
      const res = await initiate(remove, authorization);
      assert.equal(res.status, 401, String(authorization));
      assert.equal(res.headers.get("www-authenticate"), "Bearer");
      assert.equal(res.body.error, "Only the app's own server can ask for this.");
      assert.ok(!("code" in res.body));
    }
    for (const json of [
      { reauth: { action: "remove a computer" } },
      { reauth: { app: "flux", action: "remove a computer" } },
      { reauth: { app: "flux", action: "wire the money" } },
      { reauth: { app: "flux", action: "__proto__" } },
      { reauth: { app: "evil", action: "remove" } },
      { reauth: { app: "toString", action: "remove" } },
      { reauth: { app: "flux" } },
      { reauth: {} },
      { reauth: true },
    ]) {
      for (const authorization of [bearer, undefined]) {
        const res = await initiate(json, authorization);
        assert.equal(res.status, 400, JSON.stringify(json));
        assert.equal(typeof res.body.error, "string");
      }
    }
    assert.equal((await call("/api/auth/ide/initiate", { raw: "{not json", headers: { authorization: bearer } })).status, 400);
    assert.equal(await countCodes(), before, "nothing was stored");
  });

  test("initiate counts a missing or wrong secret against the address; Flux's server, showing its secret, isn't held to that limit", async () => {
    const ip = `initiate-limit-${run}`;
    const remove = { reauth: { app: "flux", action: "remove" } };
    for (let i = 0; i < 30; i++) {
      const res = await initiate(remove, i % 2 ? `Bearer ${APP_SECRET.slice(1)}` : undefined, ip);
      assert.equal(res.status, 401, `request ${i + 1}`);
    }
    const over = await initiate(remove, `Bearer ${APP_SECRET}x`, ip);
    assert.equal(over.status, 429, over.text);
    assert.ok(Number(over.headers.get("retry-after")) > 0);
    assert.equal((await initiate(undefined, undefined, ip)).status, 429, "a sign-in from that address waits too");

    const approval = await initiate(remove, bearer, ip);
    assert.equal(approval.status, 200, "Flux's server, from the same address, still starts approvals");
    const signIn = await initiate(undefined, bearer, ip);
    assert.equal(signIn.status, 200, "and sign-ins, which it may send its secret with too");
    assert.deepEqual(Object.keys(signIn.body).sort(), ["code", "expiresAt"]);
    assert.deepEqual(await row(signIn.body.code), {
      user_id: null,
      reauth_app: null,
      reauth_action: null,
      reauth_attempts: 0,
      reauthenticated_at: null,
      used_at: null,
    });
  });

  test("one click can't approve a re-auth code", async () => {
    const code = await reauthCode();
    const res = await call("/api/auth/ide/approve", { json: { code }, cookie: member.cookie });
    assert.equal(res.status, 403, res.text);
    assert.equal(res.body.reason, "password_required");
    assert.equal((await row(code)).user_id, null);
    assert.deepEqual((await poll(code)).body, { status: "pending", kind: "reauth" });
  });

  test("a wrong password is refused, and five wrong ones end the code", async () => {
    const code = await reauthCode();
    for (const left of [4, 3, 2, 1]) {
      const res = await confirm(code, "not the password", { cookie: member.cookie });
      assert.equal(res.status, 401, res.text);
      assert.deepEqual(res.body, { error: "That password isn't right.", reason: "wrong_password", attemptsLeft: left });
    }
    const fifth = await confirm(code, "still not it", { cookie: member.cookie });
    assert.equal(fifth.status, 410);
    assert.equal(fifth.body.reason, "too_many_attempts");

    const right = await confirm(code, PASSWORD, { cookie: member.cookie });
    assert.equal(right.status, 410, "the right password no longer helps");
    assert.equal(right.body.reason, "too_many_attempts");
    assert.deepEqual(await row(code), {
      user_id: null,
      reauth_app: "flux",
      reauth_action: "remove",
      reauth_attempts: 5,
      reauthenticated_at: null,
      used_at: null,
    });

    const polled = await poll(code);
    assert.equal(polled.status, 410);
    assert.deepEqual(polled.body, { status: "expired", reason: "too_many_attempts", kind: "reauth" });
    const page = await call(`/auth/ide-login?code=${code}&app=flux`, { cookie: member.cookie });
    assert.ok(page.text.includes("Too many tries"));
    assert.ok(!page.text.includes('type="password"'));
  });

  test("parallel guesses can't get past five", async () => {
    const code = await reauthCode();
    const replies = await Promise.all(
      Array.from({ length: 12 }, () => confirm(code, "guess", { cookie: other.cookie })),
    );
    assert.equal(replies.filter((r) => r.status === 401).length, 4);
    assert.equal(replies.filter((r) => r.status === 410).length, 8);
    assert.equal((await row(code)).reauth_attempts, 5);
  });

  test("the right password completes it, and only then does poll say reauthenticated", async () => {
    const code = await reauthCode("start-over");
    assert.equal((await confirm(code, "typo", { cookie: member.cookie })).status, 401);

    const res = await confirm(code, PASSWORD, { cookie: member.cookie });
    assert.equal(res.status, 200, res.text);
    assert.deepEqual(res.body, { ok: true, account: { email: member.email, name: "Test a" } });
    const stored = await row(code);
    assert.equal(stored.user_id, member.id);
    assert.equal(stored.reauth_attempts, 2);
    assert.ok(stored.reauthenticated_at instanceof Date);

    const polled = await poll(code);
    assert.equal(polled.status, 200);
    assert.deepEqual(Object.keys(polled.body).sort(), ["kind", "reauth", "reauthenticated", "reauthenticatedAt", "status", "token"]);
    assert.equal(polled.body.status, "complete");
    assert.equal(polled.body.kind, "reauth");
    assert.deepEqual(polled.body.reauth, { app: "flux", action: "start-over" });
    assert.match(polled.body.token, /^[0-9a-f]{64}$/);
    assert.equal(polled.body.reauthenticated, true);
    assert.equal(polled.body.reauthenticatedAt, stored.reauthenticated_at.toISOString());

    const me = await call("/api/auth/ide/me", { headers: { authorization: `Bearer ${polled.body.token}` } });
    assert.deepEqual(me.body, { email: member.email, displayName: "Test a" });

    const used = await poll(code);
    assert.equal(used.status, 410, "the token is handed out once");
    assert.deepEqual(used.body, { status: "expired", kind: "reauth" });
    const again = await confirm(code, PASSWORD, { cookie: member.cookie });
    assert.equal(again.status, 410);
    assert.equal(again.body.reason, "expired");
  });

  test("a re-auth code answers only to Flux's server: anyone else polling it gets nothing, and doesn't use it up", async () => {
    const code = await reauthCode();
    const others = [null, "", `Bearer ${APP_SECRET.slice(1)}`, `Basic ${APP_SECRET}`, APP_SECRET];
    for (const authorization of others) {
      const res = await poll(code, authorization);
      assert.equal(res.status, 403, String(authorization));
      assert.deepEqual(res.body, { status: "forbidden", kind: "reauth" });
    }
    assert.deepEqual((await poll(code)).body, { status: "pending", kind: "reauth" });

    // Confirmed with the password, it still tells nobody else anything, and stays Flux's.
    assert.equal((await confirm(code, PASSWORD, { cookie: member.cookie })).status, 200);
    for (const authorization of others) {
      const res = await poll(code, authorization);
      assert.equal(res.status, 403, String(authorization));
      assert.deepEqual(res.body, { status: "forbidden", kind: "reauth" });
      assert.ok(!("token" in res.body));
    }
    const untouched = await row(code);
    assert.equal(untouched.used_at, null, "not used up");
    const theirs = await poll(code);
    assert.equal(theirs.status, 200, theirs.text);
    assert.equal(theirs.body.status, "complete");
    assert.equal(theirs.body.reauthenticated, true);
    assert.deepEqual((await poll(code, null)).body, { status: "forbidden", kind: "reauth" }, "still nothing for others");
  });

  test("signed out, email and password together confirm it, without signing the browser in", async () => {
    const code = await reauthCode();
    const wrong = await confirm(code, PASSWORD, { email: "nobody@example.test" });
    assert.equal(wrong.status, 401);
    assert.deepEqual(wrong.body, { error: "That email and password don't match.", reason: "wrong_password", attemptsLeft: 4 });
    const noEmail = await confirm(code, PASSWORD, {});
    assert.equal(noEmail.status, 400);

    const res = await confirm(code, PASSWORD, { email: ` ${other.email.toUpperCase()} ` });
    assert.equal(res.status, 200, res.text);
    assert.equal(res.body.account.email, other.email);
    assert.equal(res.headers.getSetCookie().length, 0, "no session is created");
    assert.equal((await row(code)).user_id, other.id);
    assert.equal((await poll(code)).body.reauthenticated, true);
  });

  test("plain sign-in codes never carry reauthenticated, and can't use the password route", async () => {
    const plain = (await initiate()).body.code;
    const refused = await confirm(plain, PASSWORD, { cookie: member.cookie });
    assert.equal(refused.status, 400);
    assert.equal(refused.body.reason, "not_reauth");
    assert.equal((await row(plain)).user_id, null);

    const approved = await call("/api/auth/ide/approve", { json: { code: plain }, cookie: member.cookie });
    assert.equal(approved.status, 200, approved.text);
    const polled = await poll(plain, null);
    assert.equal(polled.body.status, "complete");
    assert.deepEqual(Object.keys(polled.body).sort(), ["status", "token"]);
    assert.equal((await row(plain)).reauthenticated_at, null);
  });

  test("the sign-in page names no app but its own: an inherited name in ?app= reads as an Athion app", async () => {
    const code = (await initiate()).body.code;
    const said = (html: string) => /<p class="muted">([^<]*)<\/p>/.exec(visible(html).replace(/&#x27;/g, "'"))?.[1];
    for (const who of [{}, { cookie: member.cookie }]) {
      const flux = await call(`/auth/ide-login?code=${code}&app=flux`, who);
      assert.equal(flux.status, 200);
      assert.match(said(flux.text) ?? "", /^Flux (wants to sign you in|will sign you in)/);
      for (const app of ["toString", "__proto__", "constructor", "hasOwnProperty", "valueOf", "flux&app=flux"]) {
        const page = await call(`/auth/ide-login?code=${code}&app=${app}`, who);
        assert.equal(page.status, 200, `?app=${app}`);
        assert.match(said(page.text) ?? "", /^an Athion app (wants to sign you in|will sign you in)/, `?app=${app}`);
      }
    }
    const back = (html: string) => decodeURIComponent(/href="\/login\?redirect=([^"]+)"/.exec(html)?.[1] ?? "");
    assert.equal(back((await call(`/auth/ide-login?code=${code}&app=__proto__`)).text), `/auth/ide-login?code=${code}`, "the way back doesn't carry it");
    assert.equal(back((await call(`/auth/ide-login?code=${code}&app=flux`)).text), `/auth/ide-login?code=${code}&app=flux`);
  });

  test("the database refuses reauthenticated_at on a plain code, half a re-auth code, and a user without the password check", async () => {
    const plain = (await initiate()).body.code;
    await assert.rejects(
      db.query("update ide_auth_codes set reauthenticated_at = now() where code = $1", [plain]),
      /ide_auth_codes_reauth_check/,
    );
    await assert.rejects(
      db.query("update ide_auth_codes set reauth_app = 'flux' where code = $1", [plain]),
      /ide_auth_codes_reauth_check/,
    );
    const code = await reauthCode();
    await assert.rejects(
      db.query("update ide_auth_codes set reauth_action = null where code = $1", [code]),
      /ide_auth_codes_reauth_check/,
    );
    await assert.rejects(
      db.query("update ide_auth_codes set user_id = $2 where code = $1", [code, member.id]),
      /ide_auth_codes_reauth_user_check/,
    );
  });

  test("password checks share sign-in's per-address limit", async () => {
    // A member of its own, so earlier tests don't count against its per-account limit.
    const limited = await addMember("c");
    const ip = `limit-${run}`;
    for (let i = 0; i < 10; i++) {
      const code = i % 5 === 0 ? await reauthCode() : codes[codes.length - 1];
      const status = (await confirm(code, "wrong", { cookie: limited.cookie, ip })).status;
      assert.ok(status === 401 || status === 410, `check ${i + 1} is within the limit (${status})`);
    }
    const eleventh = await confirm(await reauthCode(), PASSWORD, { cookie: limited.cookie, ip });
    assert.equal(eleventh.status, 429);
    assert.equal(eleventh.body.reason, "rate_limited");
    assert.ok(Number(eleventh.headers.get("retry-after")) > 0);
    const login = await call("/api/auth/login", { json: { login: limited.email, authKey: await keyFor(limited.email, PASSWORD) }, ip });
    assert.equal(login.status, 429, "signing in from that address is limited too");
  });

  test("requests from another site's page are refused", async () => {
    const code = await reauthCode();
    const res = await call("/api/auth/ide/reauth", {
      json: { code, authKey: await keyFor(member.email, PASSWORD) },
      cookie: member.cookie,
      headers: { origin: "https://evil.example" },
    });
    assert.equal(res.status, 403);
    assert.equal((await row(code)).reauth_attempts, 0, "no attempt was used");
  });
});
