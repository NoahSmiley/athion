// Shared by the end-to-end tests that run against a live Athion (next dev or next start) and its
// throwaway database: requests from distinct addresses, and accounts made the way pages make them,
// with a password derived to an authKey (lib/auth/kdf.ts). Not a route: nothing here is served.

import { randomBytes } from "node:crypto";
import type pg from "pg";
import { hashAuthKey } from "../../../lib/auth/auth-key";
import { hashPassword } from "../../../lib/auth/password";
import { deriveKeys, kdfJson, newSalt, type Kdf } from "../../../lib/auth/kdf";

export const BASE = process.env.ATHION_TEST_URL ?? "";
export const DB_URL = process.env.ATHION_TEST_DATABASE_URL ?? "";
export const APP_SECRET = process.env.ATHION_TEST_APP_SECRET ?? "";
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

/** Why a suite is skipped, or false: it needs a server, its database (on this machine) and Flux's secret. */
export const skipUnlessServer =
  !BASE || !DB_URL || !APP_SECRET
    ? "set ATHION_TEST_URL, ATHION_TEST_DATABASE_URL and ATHION_TEST_APP_SECRET to run"
    : !LOCAL_HOSTS.has(new URL(DB_URL).hostname)
      ? "ATHION_TEST_DATABASE_URL must point at a database on this machine"
      : false;

export const run = randomBytes(4).toString("hex");
let requests = 0;

export type Reply = { status: number; body: any; text: string; headers: Headers };

/** One request to Athion, each from its own address (X-Forwarded-For, as Caddy sets it) unless `ip` says. */
export async function call(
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

export const cookieOf = (reply: Reply) => reply.headers.getSetCookie().find((c) => c.startsWith("auth_token="))?.split(";")[0];

/** The parameters test passwords are derived with: the floor, which every client accepts, for speed. */
export const TEST_KDF: Kdf = { alg: "argon2id", m: 65536, t: 3, p: 1 };

/** A new password as a page sends it: a fresh salt, the parameters, the authKey. */
export async function credentialsFor(password: string, kdf: Kdf = TEST_KDF) {
  const salt = newSalt();
  const { authKey, unlockKey } = await deriveKeys(password, salt, kdf);
  return { salt, kdf, authKey, unlockKey };
}

/** The authKey a password derives for an account, with the salt Athion's pre-login gives for `login`. */
export async function authKeyFor(login: string, password: string, path = "/api/auth/prelogin", headers?: Record<string, string>) {
  const pre = await call(path, { json: { login }, headers });
  if (pre.status !== 200) throw new Error(`prelogin ${pre.status}: ${pre.text}`);
  return (await deriveKeys(password, pre.body.salt, pre.body.kdf)).authKey;
}

/** A keyed account (as one made since Athion stopped receiving passwords), straight into the database. */
export async function insertKeyed(db: pg.Pool, values: { email: string; username: string; password: string; displayName?: string; role?: string }) {
  const c = await credentialsFor(values.password);
  const { rows } = await db.query<{ id: string }>(
    "insert into users (email, username, kdf_salt, kdf_params, auth_key_hash, display_name, role) values ($1, $2, $3, $4, $5, $6, $7) returning id",
    [values.email, values.username, c.salt, kdfJson(c.kdf), await hashAuthKey(c.authKey), values.displayName ?? null, values.role ?? "member"],
  );
  return { id: rows[0].id, ...c };
}

/** An account from before: a bcrypt hash of the password and nothing else. */
export async function insertLegacy(db: pg.Pool, values: { email: string; username: string; password: string; displayName?: string }) {
  const { rows } = await db.query<{ id: string }>(
    "insert into users (email, username, password_hash, display_name) values ($1, $2, $3, $4) returning id",
    [values.email, values.username, await hashPassword(values.password), values.displayName ?? null],
  );
  return { id: rows[0].id };
}

/** Signs in on athion.me's sign-in route as the page does (with the one-time upgrade); the session cookie. */
export async function signIn(login: string, password: string): Promise<string> {
  const authKey = await authKeyFor(login, password);
  let res = await call("/api/auth/login", { json: { login, authKey } });
  if (res.status === 409) res = await call("/api/auth/login", { json: { login, authKey, password } });
  if (res.status !== 200) throw new Error(`sign-in ${res.status}: ${res.text}`);
  return cookieOf(res)!;
}
