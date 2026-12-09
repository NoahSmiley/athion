// Password rules v1, each reason, against the bundled list (public/passwords/common-passwords.txt).
//
//   node --import tsx --test src/lib/auth/password-rules.test.ts

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { RULE_MESSAGES, checkPasswordRules, parseCommonPasswords, type RuleReason } from "./password-rules";

const common = parseCommonPasswords(readFileSync(new URL("../../../public/passwords/common-passwords.txt", import.meta.url), "utf8"));
const reason = (password: string, owner = {}) => {
  const r = checkPasswordRules(password, common, owner);
  return r.ok ? "ok" : r.reason;
};

test("the bundled list: 11,195 entries, NFKC and lowercase, no blanks", () => {
  assert.equal(common.size, 11195);
  for (const entry of common) {
    assert.equal(entry, entry.normalize("NFKC").toLowerCase());
    assert.notEqual(entry, "");
  }
  assert.ok(common.has("password"));
  assert.ok(common.has("000webhost.com") && common.has("iloveyou1234"), "entries of 12 or more from the NCSC list are in");
});

test("short and long count code points of the NFKC form", () => {
  assert.equal(reason("eleven chr!"), "short");
  assert.equal(reason("twelve chars"), "ok");
  // Twelve characters outside the BMP are twelve code points, though 24 UTF-16 units.
  assert.equal(reason("😀🙂😃😄😅😆😉😊😋😎😍😘"), "ok");
  assert.equal(reason("😀🙂😃😄😅😆😉😊😋😎😍"), "short");
  // "ﬁ" is one character that NFKC makes two.
  assert.equal(reason("ﬁvelittlexy"), "ok");
  assert.equal(reason("x".repeat(255) + "y"), "ok");
  assert.equal(reason("x".repeat(256) + "y"), "long");
});

test("common: the list, case-insensitive and after NFKC", () => {
  // Some of these are runs or repeats too: the list comes first.
  for (const pw of ["password1234", "Password1234", "PASSWORD1234", "qwerty123456", "iloveyou1234", "ＰＡＳＳＷＯＲＤ１２３４", "aaaaaaaaaaaa", "abcdefghijkl"]) {
    assert.equal(reason(pw), "common", pw);
  }
});

test("common: a listed word with digits, spaces or punctuation around it", () => {
  assert.ok(common.has("sunshine"));
  for (const pw of ["sunshine2024!", "  sunshine 1999", "!!sunshine!!12", "1234sunshine##", "Sunshine.2026..", "(sunshine)....12"]) {
    assert.equal(reason(pw), "common", pw);
  }
  // Inside the word, or with letters around it, it is no longer the word.
  assert.equal(reason("sun-shine2024!x"), "ok");
  assert.equal(reason("sunshinemadness"), "ok");
});

test("pattern: one character, or a run of the digits, the alphabet or the keyboard, either way", () => {
  for (const pw of [
    "bbbbbbbbbbbbbb",
    "BbBbBbBbBbBbBb",
    "............",
    "zzzzzzzzzzzzzzzzzzzzzzzzzzzzzz",
    "890123456789012345678901",
    "987654321098",
    "uvwxyzabcdefgh",
    "LKJIHGFEDCBA",
    "qwertyuiopas",
    "zxcvbnmqwertyu",
    "mnbvcxzlkjhgfd",
  ]) {
    assert.ok(!common.has(pw.toLowerCase()), `${pw} isn't on the list`);
    assert.equal(reason(pw), "pattern", pw);
  }
  assert.equal(reason("abcdefghijkm"), "ok", "one off the run");
  assert.equal(reason("qwertyuiopasd!"), "ok", "punctuation breaks the run");
});

test("personal: the username or the email's name, when 4 or more characters, case-insensitive", () => {
  const owner = { username: "riley-e", email: "Riley.Edmunds@example.com" };
  assert.equal(reason("mountain riley-e lake", owner), "personal");
  assert.equal(reason("RILEY.EDMUNDS on a boat", owner), "personal");
  assert.equal(reason("mountain riley lake", owner), "ok");
  assert.equal(reason("example.com is my site", owner), "ok", "the domain doesn't count");
  // Three characters are too few to count.
  assert.equal(reason("the bob of all things", { username: "bob", email: "bob@x.io" }), "ok");
  assert.equal(reason("the bobby of all things", { username: "bobby" }), "personal");
  assert.equal(reason("anything goes here", {}), "ok");
});

test("rules apply in order, and each reason has its message", () => {
  // Short beats common; common beats pattern; pattern beats personal.
  assert.equal(reason("password"), "short");
  assert.equal(reason("123456789012"), "common");
  assert.equal(reason("uvwxyzabcdefgh", { username: "wxyz" }), "pattern");
  for (const r of ["short", "long", "common", "pattern", "personal"] as RuleReason[]) {
    assert.equal(typeof RULE_MESSAGES[r], "string");
    assert.ok(RULE_MESSAGES[r].length > 10);
  }
  const failed = checkPasswordRules("short", common);
  assert.deepEqual(failed, { ok: false, reason: "short", message: RULE_MESSAGES.short });
});
