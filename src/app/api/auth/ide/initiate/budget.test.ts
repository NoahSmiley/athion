// The initiate route's rate limits, run in-process with no database, as route.test.ts does: a
// request that gets past its limit goes on to store its code, which fails here with a
// connection error ("passed" below), and one that doesn't gets 429. node --test runs each file
// in a process of its own, so every count starts at zero here; the tests run in order, well
// within the minute they are counted over, and each says how many of each budget it found used.
//
//   node --import tsx --test src/app/api/auth/ide/initiate/budget.test.ts

import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";

process.env.DATABASE_URL = "postgres://nobody@127.0.0.1:1/nothing";
const SECRET = randomBytes(32).toString("hex");
process.env.IDE_APP_SECRET_FLUX = SECRET;
const { POST } = await import("./route");
const { APP_INITIATE_PER_MINUTE, APP_REAUTH_PER_MINUTE, INITIATE_PER_ADDRESS_PER_MINUTE } = await import("@/lib/ide-auth");

const flux = `Bearer ${SECRET}`;
const remove = { reauth: { app: "flux", action: "remove" } };
let addresses = 0;

/** One request: "passed" if it got past the rate limits and the checks after them, else its status. */
async function send(json: unknown, authorization?: string, ip = `address-${++addresses}`): Promise<"passed" | number> {
  const headers: Record<string, string> = { "content-type": "application/json", "x-forwarded-for": ip };
  if (authorization !== undefined) headers.authorization = authorization;
  const body = json === undefined ? undefined : JSON.stringify(json);
  try {
    return (await POST(new Request("http://athion.test/api/auth/ide/initiate", { method: "POST", headers, body }))).status;
  } catch (e) {
    const err = e as Error & { cause?: { code?: string } };
    if (/ECONNREFUSED/.test(`${err.message} ${err.cause?.code ?? ""} ${String(err.cause ?? "")}`)) return "passed";
    throw e;
  }
}

test("without Flux's secret, every request counts against its address, whatever it asks for", async () => {
  const ip = "one-address";
  const kinds: [unknown, string | undefined, "passed" | number][] = [
    [undefined, undefined, "passed"],
    [remove, undefined, 401],
    [remove, `Bearer ${SECRET.slice(1)}`, 401],
  ];
  for (let i = 0; i < INITIATE_PER_ADDRESS_PER_MINUTE; i++) {
    const [json, authorization, expected] = kinds[i % kinds.length];
    assert.equal(await send(json, authorization, ip), expected, `request ${i + 1}`);
  }
  for (const [json, authorization] of [[undefined, undefined], [remove, undefined], [remove, `${flux}x`], [{ reauth: true }, undefined]]) {
    assert.equal(await send(json, authorization as string | undefined, ip), 429, JSON.stringify([json, authorization]));
  }
  // Flux's own server, from that same address, isn't held to it, for either kind.
  assert.equal(await send(undefined, flux, ip), "passed");
  assert.equal(await send(remove, flux, ip), "passed");
});

test("a flood of sign-in starts through Flux uses up only its sign-ins: approvals still start", async () => {
  let signIns = 1; // the test above
  while (signIns < APP_INITIATE_PER_MINUTE) {
    assert.equal(await send(undefined, flux, `flux-server-${signIns % 3}`), "passed", `sign-in ${signIns + 1}`);
    signIns++;
  }
  assert.equal(await send(undefined, flux), 429, "the next sign-in waits");
  assert.equal(await send({ reauth: { app: "flux", action: "nope" } }, flux), 429, "so does a body that asks for nothing real");
  // Alice, removing her stolen laptop in the same minute, and others confirming key changes:
  assert.equal(await send(remove, flux), "passed");
  for (const action of ["setup", "start-over"]) assert.equal(await send({ reauth: { app: "flux", action } }, flux), "passed", action);
  // People signing in without Flux count against their own addresses, as before.
  assert.equal(await send(undefined, undefined, "someone"), "passed");
});

test("approvals have a cap of their own, which requests without the secret never reach", async () => {
  let approvals = 4; // the two tests above
  while (approvals < APP_REAUTH_PER_MINUTE) {
    assert.equal(await send(remove, flux), "passed", `approval ${approvals + 1}`);
    approvals++;
  }
  assert.equal(await send(remove, flux), 429, "the next approval waits");
  // Without the secret, a request still counts against its address, not the spent budgets.
  assert.equal(await send(remove, undefined, "someone-else"), 401);
  assert.equal(await send(undefined, undefined, "someone-else"), "passed");
});
