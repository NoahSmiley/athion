// The initiate route's answers that come before the database, run in-process:
//
//   node --import tsx --test src/app/api/auth/ide/initiate/route.test.ts
//
// DATABASE_URL points at a port nothing listens on, so a request that got as far as storing a
// code would fail with a connection error instead of answering: every refusal below is proven
// to have stored nothing. reauth.test.ts covers the rest against a running server. The rate
// limits are counted in this process, per minute: the tests run in order, well within one.

import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";

process.env.DATABASE_URL = "postgres://nobody@127.0.0.1:1/nothing";
const { POST } = await import("./route");
const { APP_INITIATE_PER_MINUTE, INITIATE_PER_ADDRESS_PER_MINUTE } = await import("@/lib/ide-auth");

const SECRET = randomBytes(32).toString("hex");
let requests = 0;
/** Requests so far that showed Flux's secret while it was set: they count against Flux's budget. */
let fluxRequests = 0;

/** One request, from its own address unless `ip` says which. */
function initiate(json: unknown, authorization?: string, ip?: string): Promise<Response> {
  const headers: Record<string, string> = { "content-type": "application/json", "x-forwarded-for": ip ?? `unit-${++requests}` };
  if (authorization !== undefined) headers.authorization = authorization;
  if (authorization === `Bearer ${SECRET}` && process.env.IDE_APP_SECRET_FLUX === SECRET) fluxRequests++;
  return POST(new Request("http://athion.test/api/auth/ide/initiate", { method: "POST", headers, body: JSON.stringify(json) }));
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

test("a missing or wrong secret counts against the address, so it can't get around the address limit", async () => {
  withSecret(SECRET);
  const ip = "one-address";
  for (let i = 0; i < INITIATE_PER_ADDRESS_PER_MINUTE; i++) {
    const res = await initiate(remove, i % 2 ? `Bearer ${SECRET.slice(1)}` : undefined, ip);
    assert.equal(res.status, 401, `request ${i + 1}`);
  }
  for (const authorization of [undefined, `Bearer ${SECRET.slice(1)}`, `Basic ${SECRET}`, "Bearer x".padEnd(80, "x")]) {
    const res = await initiate(remove, authorization, ip);
    assert.equal(res.status, 429, String(authorization));
    assert.ok(Number(res.headers.get("retry-after")) > 0);
  }
  assert.equal((await initiate(undefined, undefined, ip)).status, 429, "a sign-in from that address waits too");
  // Flux's own server, from that same address, has Flux's budget instead.
  assert.equal((await initiate({ reauth: { app: "flux", action: "nope" } }, `Bearer ${SECRET}`, ip)).status, 400);
});

// Last: it uses up Flux's budget for the minute.
test("Flux's own server has Flux's budget, whatever its address; other requests aren't held to it", async () => {
  withSecret(SECRET);
  // Counted, then refused as a bad request, so no database is needed.
  const bad = { reauth: { app: "flux", action: "nope" } };
  assert.ok(fluxRequests < APP_INITIATE_PER_MINUTE);
  while (fluxRequests < APP_INITIATE_PER_MINUTE) {
    const res = await initiate(bad, `Bearer ${SECRET}`, `flux-${fluxRequests % 3}`);
    assert.equal(res.status, 400, `request ${fluxRequests}`);
  }
  for (const ip of ["flux-0", "a-new-address"]) {
    const over = await initiate(bad, `Bearer ${SECRET}`, ip);
    assert.equal(over.status, 429, `one more from ${ip}`);
    assert.ok(Number(over.headers.get("retry-after")) > 0);
  }
  // Everything else counts against its own address, as before.
  assert.equal((await initiate(remove, undefined, "flux-0")).status, 401);
  assert.equal((await initiate(remove, `Bearer ${SECRET.slice(1)}`, "a-new-address")).status, 401);
});
