import assert from "node:assert/strict";
import test from "node:test";
import {
  APP_INITIATE_PER_MINUTE, APP_REAUTH_PER_MINUTE, INITIATE_PER_ADDRESS_PER_MINUTE, MIN_APP_SECRET_LENGTH, REAUTH_APPS, appShowingSecret,
  fromThisSite, hasAppSecret, ideAppName, initiateBudget, parseInitiateBody, reauthPhrase,
} from "./ide-auth";

const body = (reauth: unknown) => parseInitiateBody(JSON.stringify({ reauth }));
const SECRET = "f".repeat(16) + "0123456789abcdef".repeat(3);

/** A request with these headers, and IDE_APP_SECRET_FLUX set to `secret` (deleted for undefined) meanwhile. */
function withSecret<T>(secret: string | undefined, run: () => T): T {
  const before = process.env.IDE_APP_SECRET_FLUX;
  if (secret === undefined) delete process.env.IDE_APP_SECRET_FLUX;
  else process.env.IDE_APP_SECRET_FLUX = secret;
  try {
    return run();
  } finally {
    if (before === undefined) delete process.env.IDE_APP_SECRET_FLUX;
    else process.env.IDE_APP_SECRET_FLUX = before;
  }
}
const request = (authorization?: string) =>
  ({ headers: new Headers(authorization === undefined ? {} : { authorization }) }) as Request;

test("Flux's entry: its name, the variable with its secret, and the words for each action", () => {
  assert.deepEqual(REAUTH_APPS, {
    flux: {
      name: "Flux",
      secretEnv: "IDE_APP_SECRET_FLUX",
      actions: {
        setup: "set up your encryption key",
        "start-over": "start over with a new encryption key",
        remove: "remove a computer",
      },
    },
  });
});

test("no body, or one without reauth, starts a plain sign-in code as before", () => {
  for (const raw of ["", "  \n", "{}", '{"reauth": null}', '{"other": 1}']) {
    assert.deepEqual(parseInitiateBody(raw), { ok: true, reauth: null }, raw);
  }
});

test("a reauth body names an app and one of its actions, by id", () => {
  for (const action of ["setup", "start-over", "remove"]) {
    assert.deepEqual(body({ app: "flux", action }), { ok: true, reauth: { app: "flux", action } });
  }
});

test("there are no free phrases: an action must be one of the app's ids, exactly", () => {
  for (const reauth of [
    { action: "remove a computer" },
    { app: "flux", action: "remove a computer" },
    { app: "flux", action: "Remove" },
    { app: "flux", action: " remove" },
    { app: "flux", action: "remove " },
    { app: "flux", action: "wire the money" },
    { app: "flux", action: "" },
    { app: "flux" },
    { app: "flux", action: ["remove"] },
    { app: "flux", action: 1 },
  ]) {
    assert.equal(body(reauth).ok, false, JSON.stringify(reauth));
  }
});

test("only apps on the list, and only their own entries: inherited names are no app or action", () => {
  for (const app of ["evil", "Flux", "", "__proto__", "constructor", "toString", "hasOwnProperty", null, 5, { flux: true }]) {
    assert.equal(body({ app, action: "remove" }).ok, false, JSON.stringify(app));
  }
  for (const action of ["__proto__", "constructor", "toString", "valueOf", "hasOwnProperty"]) {
    assert.equal(body({ app: "flux", action }).ok, false, action);
    assert.equal(reauthPhrase("flux", action), null, action);
  }
  assert.equal(reauthPhrase("flux", "remove"), "remove a computer");
  assert.equal(reauthPhrase("__proto__", "remove"), null);
});

test("malformed bodies are refused", () => {
  for (const raw of [
    "not json",
    "[]",
    '"remove"',
    "null",
    '{"reauth": true}',
    '{"reauth": []}',
    '{"reauth": {}}',
    '{"reauth": "remove"}',
    JSON.stringify({ reauth: { app: "flux", action: "remove" }, pad: "y".repeat(5000) }),
  ]) {
    assert.equal(parseInitiateBody(raw).ok, false, raw.slice(0, 40));
  }
});

test("an app's secret counts only as the whole Bearer credential, and only when it is set and long enough", () => {
  assert.equal(MIN_APP_SECRET_LENGTH, 32);
  assert.equal(SECRET.length, 64);
  withSecret(SECRET, () => {
    assert.equal(hasAppSecret(request(`Bearer ${SECRET}`), "flux"), true);
    assert.equal(hasAppSecret(request(`bearer ${SECRET}`), "flux"), true, "the scheme is case-insensitive");
    assert.equal(hasAppSecret(request(`Bearer  ${SECRET} `), "flux"), true);
    for (const authorization of [
      undefined,
      "",
      "Bearer",
      "Bearer ",
      SECRET,
      `Basic ${SECRET}`,
      `Bearer ${SECRET.slice(0, -1)}`,
      `Bearer ${SECRET}0`,
      `Bearer ${SECRET.toUpperCase()}`,
      `Bearer ${SECRET} ${SECRET}`,
      `Bearer x${SECRET}`,
    ]) {
      assert.equal(hasAppSecret(request(authorization), "flux"), false, String(authorization));
    }
    assert.equal(hasAppSecret(request(`Bearer ${SECRET}`), "evil"), false, "no other app has it");
    assert.equal(hasAppSecret(request(`Bearer ${SECRET}`), "__proto__"), false);
  });
});

test("with the app's variable unset, empty or too short, nothing counts as its secret", () => {
  const short = "s".repeat(MIN_APP_SECRET_LENGTH - 1);
  withSecret(undefined, () => {
    assert.equal(hasAppSecret(request("Bearer "), "flux"), false);
    assert.equal(hasAppSecret(request("Bearer undefined"), "flux"), false);
    assert.equal(hasAppSecret(request(`Bearer ${SECRET}`), "flux"), false);
  });
  withSecret("", () => assert.equal(hasAppSecret(request("Bearer "), "flux"), false));
  withSecret(short, () => assert.equal(hasAppSecret(request(`Bearer ${short}`), "flux"), false));
  const exact = "e".repeat(MIN_APP_SECRET_LENGTH);
  withSecret(exact, () => assert.equal(hasAppSecret(request(`Bearer ${exact}`), "flux"), true, "32 characters is enough"));
});

test("IDE_APPS lookups take only its own names: an id a request gives is never an inherited one", () => {
  assert.equal(ideAppName("flux"), "Flux");
  for (const app of ["toString", "__proto__", "constructor", "hasOwnProperty", "valueOf", "Flux", "", ["flux"], undefined, null, 1]) {
    assert.equal(ideAppName(app), null, String(app));
  }
});

test("a request's app is the one whose secret it shows: none for a missing or wrong secret", () => {
  withSecret(SECRET, () => {
    assert.equal(appShowingSecret(request(`Bearer ${SECRET}`)), "flux");
    for (const authorization of [undefined, "", `Bearer ${SECRET.slice(1)}`, `Basic ${SECRET}`, "Bearer flux"]) {
      assert.equal(appShowingSecret(request(authorization)), null, String(authorization));
    }
  });
  withSecret(undefined, () => assert.equal(appShowingSecret(request(`Bearer ${SECRET}`)), null, "not while it is unset"));
});

test("an initiate request counts against Flux's re-auth or sign-in budget when it shows Flux's secret, else against its address", () => {
  const from = (authorization?: string) =>
    ({ headers: new Headers({ "x-forwarded-for": "203.0.113.5, 10.0.0.1", ...(authorization !== undefined && { authorization }) }) }) as Request;
  withSecret(SECRET, () => {
    assert.deepEqual(initiateBudget(from(`Bearer ${SECRET}`), true), {
      key: "ide-initiate:app:flux:reauth", limit: APP_REAUTH_PER_MINUTE, windowMs: 60_000,
    });
    assert.deepEqual(initiateBudget(from(`Bearer ${SECRET}`), false), {
      key: "ide-initiate:app:flux:sign-in", limit: APP_INITIATE_PER_MINUTE, windowMs: 60_000,
    });
    for (const reauth of [true, false]) {
      for (const authorization of [undefined, `Bearer ${SECRET.slice(1)}`, `Basic ${SECRET}`]) {
        assert.deepEqual(initiateBudget(from(authorization), reauth), {
          key: "ide-initiate:ip:203.0.113.5", limit: INITIATE_PER_ADDRESS_PER_MINUTE, windowMs: 60_000,
        }, `${reauth} ${authorization}`);
      }
    }
  });
  assert.equal(APP_INITIATE_PER_MINUTE, 300);
  assert.equal(APP_REAUTH_PER_MINUTE, 120);
  assert.equal(INITIATE_PER_ADDRESS_PER_MINUTE, 30);
});

test("browser requests count as this site's only when the Origin matches the Host", () => {
  const req = (headers: Record<string, string>) => ({ headers: new Headers(headers) }) as Request;
  assert.equal(fromThisSite(req({ host: "athion.me" })), false, "no Origin: not from a page, so not from this site");
  assert.equal(fromThisSite(req({ origin: "https://athion.me", host: "athion.me" })), true);
  assert.equal(fromThisSite(req({ origin: "https://evil.example", host: "athion.me" })), false);
  assert.equal(fromThisSite(req({ origin: "null", host: "athion.me" })), false);
});
