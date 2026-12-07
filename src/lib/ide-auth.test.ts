import assert from "node:assert/strict";
import test from "node:test";
import { REAUTH_ACTION_MAX, fromThisSite, parseInitiateBody } from "./ide-auth";

const reauth = (action: unknown) => parseInitiateBody(JSON.stringify({ reauth: { action } }));

test("no body, or one without reauth, starts a plain sign-in code as before", () => {
  for (const raw of ["", "  \n", "{}", '{"reauth": null}', '{"other": 1}']) {
    assert.deepEqual(parseInitiateBody(raw), { ok: true, reauthAction: null }, raw);
  }
});

test("a reauth body keeps its action, trimmed", () => {
  assert.deepEqual(reauth("  remove a computer "), { ok: true, reauthAction: "remove a computer" });
  assert.deepEqual(reauth("start over with a new encryption key"), {
    ok: true,
    reauthAction: "start over with a new encryption key",
  });
});

test("an action over 80 characters is refused; 80 is fine, counted in characters", () => {
  assert.equal(REAUTH_ACTION_MAX, 80);
  assert.deepEqual(reauth("a".repeat(80)), { ok: true, reauthAction: "a".repeat(80) });
  assert.equal(reauth("a".repeat(81)).ok, false);
  assert.equal(reauth(` ${"a".repeat(80)} `).ok, true, "measured after trimming");
  // Characters outside the BMP are two UTF-16 units each but one character.
  assert.equal(reauth("\u{1D400}".repeat(80)).ok, true);
  assert.equal(reauth("\u{1D400}".repeat(81)).ok, false);
});

test("control characters and invisible formatting are refused anywhere in the action", () => {
  const bad = [
    "remove\u0000 a computer",
    "remove a computer\n",
    "\tremove a computer",
    "remove a computer\u0007",
    "remove a\u007Fcomputer",
    "remove a\u0085computer",
    "‮retupmoc a evomer",
    "remove​ a computer",
    "remove a computer",
    "remove \uD800 a computer",
  ];
  for (const action of bad) assert.equal(reauth(action).ok, false, JSON.stringify(action));
});

test("malformed bodies are refused", () => {
  for (const raw of [
    "not json",
    "[]",
    '"remove a computer"',
    "null",
    '{"reauth": true}',
    '{"reauth": []}',
    '{"reauth": {}}',
    '{"reauth": {"action": 5}}',
    '{"reauth": {"action": "   "}}',
    JSON.stringify({ reauth: { action: "x" }, pad: "y".repeat(5000) }),
  ]) {
    assert.equal(parseInitiateBody(raw).ok, false, raw.slice(0, 40));
  }
});

test("browser requests count as this site's only when the Origin matches the Host", () => {
  const req = (headers: Record<string, string>) => ({ headers: new Headers(headers) }) as Request;
  assert.equal(fromThisSite(req({ host: "athion.me" })), true, "no Origin: not from a page");
  assert.equal(fromThisSite(req({ origin: "https://athion.me", host: "athion.me" })), true);
  assert.equal(fromThisSite(req({ origin: "https://evil.example", host: "athion.me" })), false);
  assert.equal(fromThisSite(req({ origin: "null", host: "athion.me" })), false);
});
