import { eq } from "drizzle-orm";
import { db } from "../src/lib/db";
import { users } from "../src/lib/db/schema";
import { findAccountById, needsWebKey } from "../src/lib/auth/accounts";
import { reissueWebKeyLink } from "../src/lib/auth/web-key";
import { webKeyLinkUrl } from "../src/lib/mail";

// The owner's fallback for the "finish signing in" email (docs/PASSWORD_VAULT.md, section 3a), for
// when mail doesn't arrive: after a password set in Flux, athion.me emails a link, and without it
// the member (the founder included) can't sign in on athion.me. Run on the server, with the
// production environment (DATABASE_URL), by someone with shell access:
//
//   npm run web-key:link -- <email>
//
// The member signs in on athion.me first, with the password they set in Flux; that makes the
// link (and tries to email it). This prints a fresh copy of it, valid 30 minutes, and when that
// sign-in asked for it.
//
// The link finishes for whatever webKey that latest sign-in chose, and anyone with the fluxKey can
// make such a sign-in (Flux's server sees fluxKeys). So the link goes only to the member, over a
// channel the owner trusts, right after the member says they just signed in, and only when the
// time printed matches; never to anyone else.

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) {
    console.error("Usage: npm run web-key:link -- <email>");
    process.exit(1);
  }
  const [row] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  const account = row ? await findAccountById(row.id) : null;
  if (!account) {
    console.error(`No account has the email ${email}.`);
    process.exit(1);
  }
  if (!needsWebKey(account)) {
    console.error(`${email} doesn't need this: its password signs in on athion.me directly (or it has none).`);
    process.exit(1);
  }
  const link = await reissueWebKeyLink(account);
  if (!link) {
    console.error(`No sign-in is waiting for ${email}: have them sign in on athion.me with the password they set in Flux, then run this again.`);
    process.exit(1);
  }
  const minutes = Math.max(0, Math.round((Date.now() - link.askedAt.getTime()) / 60_000));
  console.log(`Asked for by a sign-in on athion.me at ${link.askedAt.toISOString()} (${minutes} minute${minutes === 1 ? "" : "s"} ago).`);
  console.log(`Give it only to ${email}, over a channel you trust, and only if they just signed in at that time:`);
  console.log("it finishes for whoever made that sign-in. Valid 30 minutes, once; they enter the password they set in Flux.");
  console.log(webKeyLinkUrl(link.token));
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
