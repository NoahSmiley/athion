import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import test from "node:test";
import { FAILED_TRIES_PER_HOUR, codesHeldOff, formatSetupCode, isHexDigest, newSetupCode, readSetupCode, setupCodeHash } from "./setup-codes";

test("a new code is 12 digits, and codes differ", () => {
  const codes = Array.from({ length: 2000 }, newSetupCode);
  for (const code of codes) assert.match(code, /^\d{12}$/);
  assert.equal(new Set(codes).size, codes.length);
  // Leading zeros are kept: every position draws all ten digits over a couple of thousand codes.
  for (let i = 0; i < 12; i++) assert.equal(new Set(codes.map((c) => c[i])).size, 10, `position ${i}`);
});

test("a code is shown and read as three groups of four", () => {
  assert.equal(formatSetupCode("482913057612"), "4829 1305 7612");
  assert.equal(formatSetupCode("000000000001"), "0000 0000 0001");
});

test("typing a code: spaces and dashes don't count; anything else is no code", () => {
  for (const typed of ["482913057612", "4829 1305 7612", "4829-1305-7612", " 4829  1305\t7612 ", "4829-1305 7612"]) {
    assert.equal(readSetupCode(typed), "482913057612", JSON.stringify(typed));
  }
  for (const typed of ["48291305761", "4829130576123", "4829 1305 761O", "４８２９１３０５７６１２", "", "4829.1305.7612", "x".repeat(41)]) {
    assert.equal(readSetupCode(typed), null, JSON.stringify(typed));
  }
  for (const value of [null, undefined, 482913057612, ["482913057612"], { code: "482913057612" }]) {
    assert.equal(readSetupCode(value), null);
  }
});

test("what is stored for a code is an HMAC keyed with the server's secret, not a plain hash", () => {
  const before = process.env.JWT_SECRET;
  try {
    process.env.JWT_SECRET = "first-secret";
    const one = setupCodeHash("482913057612");
    assert.equal(one, createHmac("sha256", "first-secret").update("athion-setup-code:482913057612").digest("hex"));
    assert.equal(setupCodeHash("482913057612"), one);
    assert.notEqual(one, createHash("sha256").update("482913057612").digest("hex"));
    assert.notEqual(setupCodeHash("482913057613"), one);
    process.env.JWT_SECRET = "another-secret";
    assert.notEqual(setupCodeHash("482913057612"), one, "a copy of the database alone can't be searched");
    delete process.env.JWT_SECRET;
    assert.throws(() => setupCodeHash("482913057612"), /JWT_SECRET/);
  } finally {
    if (before === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = before;
  }
});

test("apps send their tokens' hashes as 64 lowercase hex digits", () => {
  assert.ok(isHexDigest("a".repeat(64)));
  for (const value of ["A".repeat(64), "a".repeat(63), "g".repeat(64), 1, null]) assert.equal(isHexDigest(value), false);
});

test("the failed-try budget bounds guessing: under 2 in 10 million for 10 open codes over a code's week", () => {
  assert.equal(FAILED_TRIES_PER_HOUR, 100);
  const tries = FAILED_TRIES_PER_HOUR * 24 * 7;
  assert.ok((10 * tries) / 1e12 < 2e-7);
  assert.equal(codesHeldOff().held, false);
});
