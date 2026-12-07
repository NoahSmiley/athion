// The initiate route's answers that come before the database, run in-process:
//
//   node --import tsx --test src/app/api/auth/ide/initiate/route.test.ts
//
// DATABASE_URL points at a port nothing listens on, so a request that got as far as storing a
// code would fail with a connection error instead of answering: every refusal below is proven
// to have stored nothing. reauth.test.ts covers the rest against a running server, and
// budget.test.ts the rate limits.

import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";

process.env.DATABASE_URL = "postgres://nobody@127.0.0.1:1/nothing";
const { POST } = await import("./route");

const SECRET = randomBytes(32).toString("hex");
let requests = 0;

/** One request, from an address of its own; `raw` is sent as the body as it is. */
function initiate(json: unknown, authorization?: string, raw?: string): Promise<Response> {
  const headers: Record<string, string> = { "content-type": "application/json", "x-forwarded-for": `unit-${++requests}` };
  if (authorization !== undefined) headers.authorization = authorization;
  const body = raw ?? JSON.stringify(json);
  return POST(new Request("http://athion.test/api/auth/ide/initiate", { method: "POST", headers, body }));
}

function withSecret(secret: string | undefined) {
  if (secret === undefined) delete process.env.IDE_APP_SECRET_FLUX;
  else process.env.IDE_APP_SECRET_FLUX = secret;
}

const remove = { reauth: { app: "flux", action: "remove" } };

test("with IDE_APP_SECRET_FLUX unset, no request starts a re-auth code, whatever it sends", async () => {
  withSecret(undefined);
  for (const authorization of [undefined, "Bearer ", "Bearer undefined", `Bearer ${SECRET}`]) {
    const res = await initiate(remove, authorization);
    assert.equal(res.status, 401, String(authorization));
    assert.equal(res.headers.get("www-authenticate"), "Bearer");
    assert.deepEqual(await res.json(), { error: "Only the app's own server can ask for this." });
  }
});

test("set, it wants exactly that secret", async () => {
  withSecret(SECRET);
  for (const authorization of [undefined, "", `Bearer ${SECRET.slice(1)}`, `Basic ${SECRET}`, SECRET]) {
    assert.equal((await initiate(remove, authorization)).status, 401, String(authorization));
  }
  // The right one gets as far as storing the code: here that fails, as there is no database.
  await assert.rejects(initiate(remove, `Bearer ${SECRET}`), (e: Error & { cause?: { code?: string } }) =>
    /ECONNREFUSED/.test(`${e.message} ${e.cause?.code ?? ""} ${String(e.cause ?? "")}`),
  );
});

test("an unknown app or action, or a free phrase, is a bad request even with the secret", async () => {
  withSecret(SECRET);
  for (const json of [
    { reauth: { action: "remove a computer" } },
    { reauth: { app: "flux", action: "remove a computer" } },
    { reauth: { app: "flux", action: "transfer" } },
    { reauth: { app: "other", action: "remove" } },
  ]) {
    const res = await initiate(json, `Bearer ${SECRET}`);
    assert.equal(res.status, 400, JSON.stringify(json));
    assert.equal(typeof (await res.json()).error, "string");
  }
});

test("a body over 4 KB is refused as too large, whatever it is", async () => {
  withSecret(SECRET);
  for (const raw of [JSON.stringify({ reauth: { app: "flux", action: "remove" }, pad: "x".repeat(5000) }), "x".repeat(1024 * 1024)]) {
    const res = await initiate(undefined, `Bearer ${SECRET}`, raw);
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: "The request body is too large." });
  }
});
