// Setup codes end to end: a running Athion (next dev is fine) and the database it uses, both
// throwaway. The tests add members and codes and delete them afterwards. The server runs with
// IDE_APP_SECRET_FLUX and JWT_SECRET set, and the tests are given the same values:
//
//   ATHION_TEST_URL=http://127.0.0.1:5310 \
//   ATHION_TEST_DATABASE_URL=postgres://athion@127.0.0.1:5311/athion_test \
//   ATHION_TEST_APP_SECRET=<the server's IDE_APP_SECRET_FLUX> \
//   ATHION_TEST_JWT_SECRET=<the server's JWT_SECRET> \
//   node --import tsx --test src/app/api/auth/setup-code/setup-code.test.ts
//
// Skipped unless all four are set, and refused unless the database is on this machine. The last
// test uses up the server's failed-try budget for the hour: restart the server to run again.

import assert from "node:assert/strict";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { after, before, describe, test } from "node:test";
import pg from "pg";
import { hashPassword } from "../../../../lib/auth/password";

const BASE = process.env.ATHION_TEST_URL ?? "";
const DB_URL = process.env.ATHION_TEST_DATABASE_URL ?? "";
const APP_SECRET = process.env.ATHION_TEST_APP_SECRET ?? "";
const JWT_SECRET = process.env.ATHION_TEST_JWT_SECRET ?? "";
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
const skip =
  !BASE || !DB_URL || !APP_SECRET || !JWT_SECRET
    ? "set ATHION_TEST_URL, ATHION_TEST_DATABASE_URL, ATHION_TEST_APP_SECRET and ATHION_TEST_JWT_SECRET to run"
    : !LOCAL_HOSTS.has(new URL(DB_URL).hostname)
      ? "ATHION_TEST_DATABASE_URL must point at a database on this machine"
      : false;

const run = randomBytes(4).toString("hex");
const PASSWORD = "correct horse battery staple";
const bearer = `Bearer ${APP_SECRET}`;
let requests = 0;

type Reply = { status: number; body: any; text: string; headers: Headers };

/** One request to Athion, each from its own address unless `ip` says (X-Forwarded-For, as Caddy sets it). */
async function call(
  path: string,
  init: { method?: string; json?: unknown; cookie?: string; ip?: string; headers?: Record<string, string> } = {},
): Promise<Reply> {
  const headers: Record<string, string> = { "x-forwarded-for": init.ip ?? `test-${run}-${++requests}`, ...init.headers };
  if (init.cookie) headers.cookie = init.cookie;
  if (init.json !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(BASE + path, {
    method: init.method ?? (init.json !== undefined ? "POST" : "GET"),
    headers,
    body: init.json === undefined ? undefined : JSON.stringify(init.json),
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

const cookieOf = (reply: Reply) => reply.headers.getSetCookie().find((c) => c.startsWith("auth_token="))?.split(";")[0];
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const hmac = (digits: string) => createHmac("sha256", JWT_SECRET).update(`athion-setup-code:${digits}`).digest("hex");
const digitsOf = (shown: string) => shown.replace(/\s/g, "");
/** A token as an app makes one: 32 random bytes in hex. */
const newToken = () => randomBytes(32).toString("hex");

describe("setup codes", { skip }, () => {
  let db: pg.Pool;
  let founder: { id: string; cookie: string };
  let plain: { id: string; cookie: string };
  let n = 0;

  /** An account signed in with a password, with `role`. */
  async function account(role: string) {
    const email = `setup-${role}-${run}@example.test`;
    const { rows } = await db.query<{ id: string }>(
      "insert into users (email, username, password_hash, display_name, role) values ($1, $2, $3, $4, $5) returning id",
      [email, `setup-${role}-${run}`, await hashPassword(PASSWORD), `Test ${role}`, role],
    );
    const login = await call("/api/auth/login", { json: { email, password: PASSWORD } });
    assert.equal(login.status, 200, login.text);
    return { id: rows[0].id, cookie: cookieOf(login)! };
  }

  /** Adds a member as the founder; the reply holds the code, shown once. */
  async function add(name = `Member ${n + 1}`) {
    n += 1;
    const username = `setup-m${n}-${run}`;
    const email = `setup-m${n}-${run}@example.test`;
    const res = await call("/api/admin/members", { json: { name, username, email }, cookie: founder.cookie });
    assert.equal(res.status, 201, res.text);
    return { id: res.body.member.id as string, email, name, code: res.body.code.digits as string, expiresAt: res.body.code.expiresAt as string };
  }

  const redeem = (code: string, passwordToken?: string | null, authorization: string | null = bearer) =>
    call("/api/auth/setup-code/redeem", {
      json: passwordToken === undefined ? { code } : { code, passwordToken },
      headers: authorization === null ? undefined : { authorization },
    });

  const events = async (userId: string) =>
    (await db.query<{ kind: string; detail: string | null }>("select kind, detail from member_events where user_id = $1 order by id", [userId])).rows;

  before(async () => {
    db = new pg.Pool({ connectionString: DB_URL });
    founder = await account("founder");
    plain = await account("member");
  });

  after(async () => {
    if (!db) return;
    await db.query("delete from member_events where user_id in (select id from users where email like $1)", [`setup-%-${run}@example.test`]);
    await db.query("delete from member_events where actor_id in (select id from users where email like $1)", [`setup-%-${run}@example.test`]);
    await db.query("delete from users where email like $1", [`setup-%-${run}@example.test`]);
    await db.end();
  });

  test("only the founder adds members, from athion.me's own pages", async () => {
    const json = { name: "X", username: `setup-x-${run}`, email: `setup-x-${run}@example.test` };
    assert.equal((await call("/api/admin/members", { json })).status, 401);
    assert.equal((await call("/api/admin/members", { json, cookie: plain.cookie })).status, 403);
    const crossSite = await call("/api/admin/members", { json, cookie: founder.cookie, headers: { origin: "https://evil.example" } });
    assert.equal(crossSite.status, 403);
    assert.equal((await db.query("select 1 from users where email = $1", [json.email])).rowCount, 0);
  });

  test("adding a member makes an account with no password and a code shown once, stored only as an HMAC", async () => {
    const m = await add("Riley Edmunds");
    assert.match(m.code, /^\d{4} \d{4} \d{4}$/);
    const days = (Date.parse(m.expiresAt) - Date.now()) / 86_400_000;
    assert.ok(days > 6.99 && days <= 7, `expires in ${days} days`);

    const { rows: [user] } = await db.query("select password_hash, display_name, invited_by, role from users where id = $1", [m.id]);
    assert.equal(user.password_hash, null);
    assert.equal(user.display_name, "Riley Edmunds");
    assert.equal(user.invited_by, founder.id);
    assert.equal(user.role, "member");

    const { rows: codes } = await db.query("select code_hash from setup_codes where user_id = $1", [m.id]);
    assert.equal(codes.length, 1);
    assert.equal(codes[0].code_hash, hmac(digitsOf(m.code)));
    const dump = JSON.stringify((await db.query("select * from setup_codes where user_id = $1", [m.id])).rows);
    assert.ok(!dump.includes(digitsOf(m.code)), "the digits are nowhere in the database");
    assert.deepEqual((await events(m.id)).map((e) => e.kind), ["added", "code"]);
    // Without a password, the account can't sign in with one.
    assert.equal((await call("/api/auth/login", { json: { email: m.email, password: "" } })).status, 400);
    assert.equal((await call("/api/auth/login", { json: { email: m.email, password: "anything at all" } })).status, 401);
  });

  test("a taken email or username, or a field that isn't valid, adds nobody", async () => {
    const m = await add();
    const taken = await call("/api/admin/members", { json: { name: "Y", username: `setup-y-${run}`, email: m.email }, cookie: founder.cookie });
    assert.equal(taken.status, 409);
    assert.equal(taken.body.field, "email");
    const user = await call("/api/admin/members", { json: { name: "Y", username: `setup-m${n}-${run}`, email: `setup-y-${run}@example.test` }, cookie: founder.cookie });
    assert.equal(user.status, 409);
    assert.equal(user.body.field, "username");
    for (const [json, field] of [
      [{ name: "", username: `setup-y-${run}`, email: `setup-y-${run}@example.test` }, "name"],
      [{ name: "Y", username: "admin", email: `setup-y-${run}@example.test` }, "username"],
      [{ name: "Y", username: "no spaces", email: `setup-y-${run}@example.test` }, "username"],
      [{ name: "Y", username: `setup-y-${run}`, email: "not an email" }, "email"],
    ] as const) {
      const res = await call("/api/admin/members", { json, cookie: founder.cookie });
      assert.equal(res.status, 400, JSON.stringify(json));
      assert.equal(res.body.field, field);
    }
  });

  test("Flux's server redeems a code with its secret, once; nobody else can", async () => {
    const m = await add("Barnezi");
    const without = await redeem(m.code, undefined, null);
    assert.equal(without.status, 401);
    assert.equal((await redeem(m.code, undefined, "Bearer wrong-secret-0123456789abcdef0123456789")).status, 401);
    const { rows: [still] } = await db.query("select used_at from setup_codes where user_id = $1", [m.id]);
    assert.equal(still.used_at, null, "a refused redemption leaves the code as it was");

    // Typed as the member might: dashes, no spaces.
    const ok = await redeem(m.code.replace(/ /g, "-"));
    assert.equal(ok.status, 200, ok.text);
    assert.deepEqual(ok.body, { email: m.email, displayName: "Barnezi", username: `setup-m${n}-${run}`, passwordToken: false });
    const again = await redeem(m.code);
    assert.equal(again.status, 410);
    assert.equal(again.body.reason, "used");
    assert.equal(again.body.error, "That code was already used. Ask for a new one.");
    assert.deepEqual((await events(m.id)).map((e) => [e.kind, e.detail]).slice(-1), [["used", "flux"]]);
  });

  test("a wrong or malformed code is refused, and so is a malformed password token", async () => {
    const wrong = await redeem("0000 0000 0000");
    assert.equal(wrong.status, 404);
    assert.equal(wrong.body.reason, "invalid");
    assert.equal((await redeem("not a code")).status, 404);
    const m = await add();
    const badToken = await redeem(m.code, "not-a-hash");
    assert.equal(badToken.status, 400);
    assert.equal((await redeem(m.code)).status, 200, "the code still works");
  });

  test("an expired code, or one replaced by a new code, or revoked, no longer works", async () => {
    const m = await add();
    await db.query("update setup_codes set expires_at = now() - interval '1 second' where user_id = $1", [m.id]);
    const expired = await redeem(m.code);
    assert.equal(expired.status, 410);
    assert.equal(expired.body.reason, "expired");

    const fresh = await call(`/api/admin/members/${m.id}/code`, { method: "POST", cookie: founder.cookie });
    assert.equal(fresh.status, 201, fresh.text);
    const replaced = await call(`/api/admin/members/${m.id}/code`, { method: "POST", cookie: founder.cookie });
    assert.equal(replaced.status, 201);
    const old = await redeem(fresh.body.code.digits);
    assert.equal(old.status, 410);
    assert.equal(old.body.reason, "revoked");
    assert.equal((await db.query("select 1 from setup_codes where user_id = $1 and used_at is null and revoked_at is null", [m.id])).rowCount, 1, "one open code at a time");

    assert.equal((await call(`/api/admin/members/${m.id}/code`, { method: "DELETE", cookie: plain.cookie })).status, 403);
    assert.equal((await call(`/api/admin/members/${m.id}/code`, { method: "DELETE", cookie: founder.cookie })).status, 200);
    assert.equal((await call(`/api/admin/members/${m.id}/code`, { method: "DELETE", cookie: founder.cookie })).status, 404);
    const revoked = await redeem(replaced.body.code.digits);
    assert.equal(revoked.status, 410);
    assert.equal(revoked.body.reason, "revoked");
    assert.deepEqual((await events(m.id)).map((e) => e.kind), ["added", "code", "code", "code", "revoked"]);
  });

  test("the app's password token is kept, as a hash, only for an account without a password", async () => {
    const m = await add();
    const token = newToken();
    const ok = await redeem(m.code, sha256(token));
    assert.equal(ok.body.passwordToken, true);
    const { rows: kept } = await db.query("select purpose, expires_at from password_reset_tokens where token_hash = $1", [sha256(token)]);
    assert.equal(kept[0].purpose, "first-password");
    assert.ok((kept[0].expires_at.getTime() - Date.now()) / 86_400_000 > 364);
    assert.equal((await db.query("select 1 from password_reset_tokens where token_hash = $1", [token])).rowCount, 0);

    // A member with a password redeems a new code: Flux signs them in, and no token is kept.
    const fresh = await call(`/api/admin/members/${plain.id}/code`, { method: "POST", cookie: founder.cookie });
    const other = newToken();
    const withPassword = await redeem(fresh.body.code.digits, sha256(other));
    assert.equal(withPassword.status, 200);
    assert.equal(withPassword.body.passwordToken, false);
    assert.equal((await db.query("select 1 from password_reset_tokens where token_hash = $1", [sha256(other)])).rowCount, 0);
  });

  test("the first-password token chooses a password once, signs the browser in, and then never again", async () => {
    const m = await add("Quinn");
    const token = newToken();
    await redeem(m.code, sha256(token));

    const usable = await call("/api/auth/setup-code/password", { json: { passwordToken: sha256(token) }, headers: { authorization: bearer } });
    assert.deepEqual(usable.body, { usable: true });
    assert.equal((await call("/api/auth/setup-code/password", { json: { passwordToken: sha256(token) } })).status, 401);

    const check = await call("/api/auth/password/first/check", { json: { token } });
    assert.deepEqual(check.body, { ok: true, account: { name: "Quinn", email: m.email } });
    assert.equal((await call("/api/auth/password/first", { json: { token, password: "short" } })).status, 400);
    const chosen = await call("/api/auth/password/first", { json: { token, password: PASSWORD } });
    assert.equal(chosen.status, 200, chosen.text);
    assert.ok(cookieOf(chosen), "choosing signs the browser in");
    assert.equal((await call("/api/auth/login", { json: { email: m.email, password: PASSWORD } })).status, 200);

    const again = await call("/api/auth/password/first", { json: { token, password: "another password" } });
    assert.equal(again.status, 410);
    assert.equal((await call("/api/auth/login", { json: { email: m.email, password: "another password" } })).status, 401);
    const after = await call("/api/auth/setup-code/password", { json: { passwordToken: sha256(token) }, headers: { authorization: bearer } });
    assert.deepEqual(after.body, { usable: false });
    assert.deepEqual((await events(m.id)).map((e) => [e.kind, e.detail]).slice(-2), [["used", "flux"], ["password", "flux"]]);
  });

  test("a first-password token never resets a password, here or through the emailed reset link", async () => {
    const m = await add();
    const token = newToken();
    await redeem(m.code, sha256(token));
    await db.query("update users set password_hash = $1 where id = $2", [await hashPassword(PASSWORD), m.id]);
    // The emailed reset link's route takes "reset" tokens only: this one is unused, unexpired and the member's.
    const reset = await call("/api/auth/reset-password/confirm", { json: { token, newPassword: "taken over" } });
    assert.equal(reset.status, 400);
    const check = await call("/api/auth/password/first/check", { json: { token } });
    assert.equal(check.status, 409);
    assert.equal(check.body.reason, "has_password");
    const chosen = await call("/api/auth/password/first", { json: { token, password: "taken over" } });
    assert.equal(chosen.status, 409);
    assert.equal(cookieOf(chosen), undefined);
    assert.equal((await call("/api/auth/login", { json: { email: m.email, password: PASSWORD } })).status, 200);
  });

  test("a member who chose no password confirms a key change by choosing one, then the usual password check", async () => {
    const m = await add();
    const token = newToken();
    await redeem(m.code, sha256(token));
    const started = await call("/api/auth/ide/initiate", { json: { reauth: { app: "flux", action: "remove" } }, headers: { authorization: bearer } });
    assert.equal(started.status, 200, started.text);
    const code = started.body.code;

    // Signed out, the re-auth route can't confirm an account without a password.
    const before = await call("/api/auth/ide/reauth", { json: { code, email: m.email, password: PASSWORD } });
    assert.equal(before.status, 401);
    // The page chooses the password with the token, then confirms through the same route, signed in.
    const chosen = await call("/api/auth/password/first", { json: { token, password: PASSWORD } });
    const confirmed = await call("/api/auth/ide/reauth", { json: { code, password: PASSWORD }, cookie: cookieOf(chosen) });
    assert.equal(confirmed.status, 200, confirmed.text);
    const polled = await call("/api/auth/ide/poll", { json: { code }, headers: { authorization: bearer } });
    assert.equal(polled.body.status, "complete");
    assert.equal(polled.body.reauthenticated, true);
    const me = await call("/api/auth/ide/me", { headers: { authorization: `Bearer ${polled.body.token}` } });
    assert.equal(me.body.email, m.email);
    await db.query("delete from ide_auth_codes where code = $1", [code]);
  });

  test("at the door, a code says whose it is, then sets the password it is given and signs in", async () => {
    const m = await add("Riley");
    const check = await call("/api/auth/setup-code/check", { json: { code: m.code } });
    assert.deepEqual(check.body, { ok: true, name: "Riley", email: m.email });
    assert.equal((await call("/api/auth/setup-code/claim", { json: { code: m.code, password: "short" } })).status, 400);
    const claimed = await call("/api/auth/setup-code/claim", { json: { code: m.code, password: PASSWORD } });
    assert.equal(claimed.status, 200, claimed.text);
    assert.equal(claimed.body.name, "Riley");
    assert.equal(typeof claimed.body.memberNumber, "number");
    assert.ok(cookieOf(claimed));
    assert.equal((await call("/api/auth/login", { json: { email: m.email, password: PASSWORD } })).status, 200);
    assert.equal((await call("/api/auth/setup-code/check", { json: { code: m.code } })).body.reason, "used");
    assert.deepEqual((await events(m.id)).map((e) => [e.kind, e.detail]).slice(-2), [["used", "web"], ["password", "web"]]);
    const crossSite = await call("/api/auth/setup-code/claim", { json: { code: m.code, password: PASSWORD }, headers: { origin: "https://evil.example" } });
    assert.equal(crossSite.status, 403);
  });

  test("a new code at the door replaces a forgotten password", async () => {
    const fresh = await call(`/api/admin/members/${plain.id}/code`, { method: "POST", cookie: founder.cookie });
    const claimed = await call("/api/auth/setup-code/claim", { json: { code: fresh.body.code.digits, password: "a brand new password" } });
    assert.equal(claimed.status, 200, claimed.text);
    const email = `setup-member-${run}@example.test`;
    assert.equal((await call("/api/auth/login", { json: { email, password: "a brand new password" } })).status, 200);
    await db.query("update users set password_hash = $1 where id = $2", [await hashPassword(PASSWORD), plain.id]);
  });

  test("one address gets 10 tries at the door in 10 minutes", async () => {
    const ip = `door-${run}`;
    for (let i = 0; i < 10; i++) assert.equal((await call("/api/auth/setup-code/check", { json: { code: "1111 1111 1111" }, ip })).status, 404);
    const limited = await call("/api/auth/setup-code/check", { json: { code: "1111 1111 1111" }, ip });
    assert.equal(limited.status, 429);
  });

  // Last: it uses up the server's budget for the hour.
  test("past 100 failed tries an hour, from anywhere, even a right code is refused", async () => {
    const m = await add();
    let status = 0;
    for (let i = 0; i < 120 && status !== 429; i++) status = (await redeem(`${String(i).padStart(4, "0")} 0000 0000`)).status;
    assert.equal(status, 429);
    const right = await redeem(m.code);
    assert.equal(right.status, 429);
    assert.equal(right.body.reason, "busy");
    assert.ok(Number(right.headers.get("retry-after")) > 0);
    const door = await call("/api/auth/setup-code/check", { json: { code: m.code } });
    assert.equal(door.status, 429);
    const { rows: [row] } = await db.query("select used_at from setup_codes where user_id = $1 and revoked_at is null", [m.id]);
    assert.equal(row.used_at, null, "a refused code isn't spent");
  });
});
