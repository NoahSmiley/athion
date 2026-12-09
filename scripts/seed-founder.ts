import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { db } from "../src/lib/db";
import { users } from "../src/lib/db/schema";
import { credentialColumns } from "../src/lib/auth/accounts";
import { ISSUED_KDF, deriveKeys, newSalt } from "../src/lib/auth/kdf";
import { checkPasswordRules, parseCommonPasswords } from "../src/lib/auth/password-rules";

// Makes the founder's account, as a page would: the password is checked against the rules and
// derived here (Argon2id, then the authKey), and only the salt, parameters and a hash of the
// authKey are stored. The database never holds the password or anything that opens Flux's vault.

async function main() {
  const email = process.argv[2]?.toLowerCase().trim();
  const password = process.argv[3] ?? process.env.SEED_PASSWORD;
  if (!email || !password) {
    console.error("Usage: tsx scripts/seed-founder.ts <email> <password>  (or set SEED_PASSWORD)");
    process.exit(1);
  }
  const common = parseCommonPasswords(readFileSync(new URL("../public/passwords/common-passwords.txt", import.meta.url), "utf8"));
  const rules = checkPasswordRules(password, common, { email });
  if (!rules.ok) {
    console.error(rules.message);
    process.exit(1);
  }

  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing.length > 0) {
    console.log(`User already exists: ${email}`);
    process.exit(0);
  }

  const salt = newSalt();
  const kdf = { ...ISSUED_KDF };
  const { authKey } = await deriveKeys(password, salt, kdf);
  const inserted = await db
    .insert(users)
    .values({ email, ...(await credentialColumns({ salt, kdf, authKey })), displayName: "Founder", role: "founder" })
    .returning();

  console.log(`Founder created: ${inserted[0].email}`);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
