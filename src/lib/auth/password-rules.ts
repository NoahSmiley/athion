// Password rules v1 (docs/PASSWORD_VAULT.md, section 3). Athion never sees a password, so only the
// page (or app) where one is chosen can check it; a modified client could only hurt its own account.
// In order, on pw = NFKC(password) and low = pw lowercased:
//
//   1. 12 to 256 characters (code points)                                         short / long
//   2. low isn't in the bundled list of common passwords                           common
//   3. low, without leading and trailing digits, spaces and ASCII punctuation,
//      isn't in the list either (a common word with numbers added)                 common
//   4. not one character repeated, and not a run of a simple sequence: all of low
//      within "0123456789" x4, "abcdefghijklmnopqrstuvwxyz" x2,
//      "qwertyuiopasdfghjklzxcvbnm" x2, or one of those reversed                   pattern
//   5. doesn't contain the account's username or its email's local part (each when
//      it has 4 or more characters), case-insensitive                              personal
//
// The list is public/passwords/common-passwords.txt (SecLists, MIT; LICENSE.seclists.txt beside it),
// one entry per line, already NFKC and lowercase. Pages load it only where a password is chosen.

export type RuleReason = "short" | "long" | "common" | "pattern" | "personal";

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 256;

export const RULE_MESSAGES: Readonly<Record<RuleReason, string>> = {
  short: `Use at least ${MIN_PASSWORD_LENGTH} characters. A few ordinary words in a row is a good way to get there.`,
  long: `Use at most ${MAX_PASSWORD_LENGTH} characters.`,
  common: "That's one of the passwords people use most, so it would be among the first guessed. Choose another.",
  pattern: "That's a repeated character or a run along the keyboard or alphabet. Choose another.",
  personal: "Leave your username and the name in your email address out of your password.",
};

export type RuleResult = { ok: true } | { ok: false; reason: RuleReason; message: string };

/** Who the password is for: rule 5 keeps their username and email's local part out of it. */
export type PasswordOwner = { username?: string | null; email?: string | null };

const SEQUENCES = ["0123456789".repeat(4), "abcdefghijklmnopqrstuvwxyz".repeat(2), "qwertyuiopasdfghjklzxcvbnm".repeat(2)];
const ALL_SEQUENCES = [...SEQUENCES, ...SEQUENCES.map((s) => [...s].reverse().join(""))];

// Digits, the space, and ASCII punctuation: ! " # $ % & ' ( ) * + , - . / : ; < = > ? @ [ \ ] ^ _ ` { | } ~
const EDGE = "[0-9 !-/:-@\\[-`{-~]+";
const EDGES = new RegExp(`^${EDGE}|${EDGE}$`, "g");

const codePoints = (s: string) => Array.from(s).length;

/** The list's text as a set of entries. */
export function parseCommonPasswords(text: string): Set<string> {
  return new Set(text.split("\n").filter((line) => line !== ""));
}

/** Checks a new password against rules v1, in order; the first rule it breaks is the answer. */
export function checkPasswordRules(password: string, common: ReadonlySet<string>, owner: PasswordOwner = {}): RuleResult {
  const fail = (reason: RuleReason): RuleResult => ({ ok: false, reason, message: RULE_MESSAGES[reason] });
  const pw = password.normalize("NFKC");
  const low = pw.toLowerCase();

  const length = codePoints(pw);
  if (length < MIN_PASSWORD_LENGTH) return fail("short");
  if (length > MAX_PASSWORD_LENGTH) return fail("long");

  if (common.has(low)) return fail("common");
  const core = low.replace(EDGES, "");
  if (core !== "" && common.has(core)) return fail("common");

  if (new Set(Array.from(low)).size === 1) return fail("pattern");
  if (ALL_SEQUENCES.some((s) => s.includes(low))) return fail("pattern");

  const personal = [owner.username ?? "", (owner.email ?? "").split("@")[0]]
    .map((s) => s.normalize("NFKC").toLowerCase().trim())
    .filter((s) => codePoints(s) >= 4);
  if (personal.some((s) => low.includes(s))) return fail("personal");

  return { ok: true };
}

/** Where pages load the list from (public/passwords/). */
export const COMMON_PASSWORDS_PATH = "/passwords/common-passwords.txt";
