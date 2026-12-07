// Re-auth codes end to end: a running Athion (next dev is fine) and the database it uses.
// Both must be throwaway; the tests add members and codes and delete them afterwards.
//
//   ATHION_TEST_URL=http://127.0.0.1:4850 \
//   ATHION_TEST_DATABASE_URL=postgres://athion@127.0.0.1:4851/athion_test \
//   node --import tsx --test src/app/api/auth/ide/reauth.test.ts
//
// Skipped unless both are set, and refused unless the database is on this machine.

import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, describe, test } from "node:test";
import pg from "pg";
import { hashPassword } from "../../../../lib/auth/password";

const BASE = process.env.ATHION_TEST_URL ?? "";
const DB_URL = process.env.ATHION_TEST_DATABASE_URL ?? "";
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
const skip =
  !BASE || !DB_URL
    ? "set ATHION_TEST_URL and ATHION_TEST_DATABASE_URL to run"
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
    const { rows } = await db.query<{ id: string }>(
      "insert into users (email, username, password_hash, display_name) values ($1, $2, $3, $4) returning id",
      [email, `reauth-${tag}-${run}`, await hashPassword(PASSWORD), `Test ${tag}`],
    );
    const login = await call("/api/auth/login", { json: { email, password: PASSWORD } });
    assert.equal(login.status, 200, login.text);
    const cookie = login.headers.getSetCookie().find((c) => c.startsWith("auth_token="));
    assert.ok(cookie, "sign-in sets the session cookie");
    return { id: rows[0].id, email, cookie: cookie.split(";")[0] };
  }

  async function initiate(json?: unknown): Promise<Reply> {
    const res = await call("/api/auth/ide/initiate", json === undefined ? { method: "POST" } : { json });
    if (res.status === 200) codes.push(res.body.code);
    return res;
  }

  async function reauthCode(action = "remove a computer"): Promise<string> {
    const res = await initiate({ reauth: { action } });
    assert.equal(res.status, 200, res.text);
    return res.body.code;
  }

  const row = async (code: string) =>
    (
      await db.query(
        "select user_id, reauth_action, reauth_attempts, reauthenticated_at from ide_auth_codes where code = $1",
        [code],
      )
    ).rows[0];

  const confirm = (code: string, password: string, who: { cookie?: string; email?: string; ip?: string }) =>
    call("/api/auth/ide/reauth", {
      json: who.email ? { code, password, email: who.email } : { code, password },
      cookie: who.cookie,
      ip: who.ip,
    });

  const poll = (code: string) => call("/api/auth/ide/poll", { json: { code } });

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

  test("initiate with reauth stores the action, and the page names it and the account", async () => {
    const res = await initiate({ reauth: { action: "  remove a computer  " } });
    assert.equal(res.status, 200, res.text);
    assert.match(res.body.code, /^[0-9a-f]{64}$/);
    assert.ok(!Number.isNaN(Date.parse(res.body.expiresAt)));
    assert.deepEqual(res.body.reauth, { action: "remove a computer" });
    assert.deepEqual(await row(res.body.code), {
      user_id: null,
      reauth_action: "remove a computer",
      reauth_attempts: 0,
      reauthenticated_at: null,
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
    assert.equal((await row(plain.body.code)).reauth_action, null);
  });

  test("the action is shown as text, never as HTML", async () => {
    const code = await reauthCode("<img src=x onerror=alert(1)> & leave");
    const page = await call(`/auth/ide-login?code=${code}&app=flux`, { cookie: member.cookie });
    assert.ok(page.text.includes("&lt;img src=x onerror=alert(1)&gt; &amp; leave"), "escaped");
    assert.ok(!page.text.includes("<img src=x"), "not markup");
  });

  test("an action over 80 characters, or with control characters, is refused", async () => {
    const before = Number((await db.query("select count(*) from ide_auth_codes")).rows[0].count);
    for (const json of [
      { reauth: { action: "a".repeat(81) } },
      { reauth: { action: "remove\u0000 a computer" } },
      { reauth: { action: "remove a computer\n" } },
      { reauth: { action: "remove\ta computer" } },
      { reauth: { action: "‮retupmoc a evomer" } },
      { reauth: { action: "   " } },
      { reauth: {} },
      { reauth: true },
    ]) {
      const res = await initiate(json);
      assert.equal(res.status, 400, JSON.stringify(json));
      assert.equal(typeof res.body.error, "string");
    }
    assert.equal((await call("/api/auth/ide/initiate", { raw: "{not json" })).status, 400);
    const after = Number((await db.query("select count(*) from ide_auth_codes")).rows[0].count);
    assert.equal(after, before, "nothing was stored");

    const longest = await initiate({ reauth: { action: "a".repeat(80) } });
    assert.equal(longest.status, 200, "80 characters is fine");
  });

  test("one click can't approve a re-auth code", async () => {
    const code = await reauthCode();
    const res = await call("/api/auth/ide/approve", { json: { code }, cookie: member.cookie });
    assert.equal(res.status, 403, res.text);
    assert.equal(res.body.reason, "password_required");
    assert.equal((await row(code)).user_id, null);
    assert.deepEqual((await poll(code)).body, { status: "pending" });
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
      reauth_action: "remove a computer",
      reauth_attempts: 5,
      reauthenticated_at: null,
    });

    const polled = await poll(code);
    assert.equal(polled.status, 410);
    assert.deepEqual(polled.body, { status: "expired", reason: "too_many_attempts" });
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
    const code = await reauthCode("start over with a new encryption key");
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
    assert.equal(polled.body.status, "complete");
    assert.match(polled.body.token, /^[0-9a-f]{64}$/);
    assert.equal(polled.body.reauthenticated, true);
    assert.equal(polled.body.reauthenticatedAt, stored.reauthenticated_at.toISOString());

    const me = await call("/api/auth/ide/me", { headers: { authorization: `Bearer ${polled.body.token}` } });
    assert.deepEqual(me.body, { email: member.email, displayName: "Test a" });

    assert.equal((await poll(code)).status, 410, "the token is handed out once");
    const again = await confirm(code, PASSWORD, { cookie: member.cookie });
    assert.equal(again.status, 410);
    assert.equal(again.body.reason, "expired");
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
    const polled = await poll(plain);
    assert.equal(polled.body.status, "complete");
    assert.deepEqual(Object.keys(polled.body).sort(), ["status", "token"]);
    assert.equal((await row(plain)).reauthenticated_at, null);
  });

  test("the database refuses reauthenticated_at on a plain code", async () => {
    const plain = (await initiate()).body.code;
    await assert.rejects(
      db.query("update ide_auth_codes set reauthenticated_at = now() where code = $1", [plain]),
      /ide_auth_codes_reauth_check/,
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
    const login = await call("/api/auth/login", { json: { email: limited.email, password: PASSWORD }, ip });
    assert.equal(login.status, 429, "signing in from that address is limited too");
  });

  test("requests from another site's page are refused", async () => {
    const code = await reauthCode();
    const res = await call("/api/auth/ide/reauth", {
      json: { code, password: PASSWORD },
      cookie: member.cookie,
      headers: { origin: "https://evil.example" },
    });
    assert.equal(res.status, 403);
    assert.equal((await row(code)).reauth_attempts, 0, "no attempt was used");
  });
});
