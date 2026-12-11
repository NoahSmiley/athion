import { db } from "@/lib/db";
import { memberEvents } from "@/lib/db/schema";
import { burnPasswordCheck, memberOf, readFluxUpgradeCredentials, readOldPassword, upgradeLegacy, vaultOf } from "@/lib/auth/accounts";
import { bodyOf, callerFor, json, refusals, withoutFluxSecret } from "../shared";

/**
 * POST { login, password, salt, kdf, authKey, webKeyHash, clientAddress? } from Flux's server: an
 * account from before (a bcrypt hash; `login` answered 409 `upgrade`) moves to the new sign-in as
 * its member signs in to Flux, with the SAME password and nothing else to do. The app derived new
 * keys from that password with a fresh salt and the issued parameters: `authKey` is their fluxKey,
 * `webKeyHash` the SHA-256 of their webKey. `password` is the password itself, as typed: the one
 * time it reaches Athion since the account's last bcrypt sign-in, to be checked against the bcrypt
 * hash (lib/auth/accounts.ts, upgradeLegacy). It is never stored or logged. A signed-in Flux
 * session sends `email` and its `session` (sealed?, proven?, device?) in place of `login`, as
 * `confirm` does.
 *
 * Both verifiers are set (the web one too: whoever holds the password could set it on athion.me's
 * own sign-in anyway), the vault is dropped (there is none) and the epoch goes up by one, as every
 * upgrade does. 200 `{ member, vault }`, as `login` answers; 401 `invalid` for a wrong password, a
 * login that names no account, an account without a password, or one already upgraded (each after
 * one bcrypt check's worth of time); 400; 429. Counted as `login` (or `confirm`, with a session) is.
 */
export async function POST(request: Request) {
  const refused = withoutFluxSecret(request);
  if (refused) return refused;
  const body = await bodyOf(request);
  if (!body) return refusals.bad("The body must be a JSON object.");
  const password = readOldPassword(body.password);
  if (!password) return refusals.bad("password must be the account's password, as typed.");
  const creds = readFluxUpgradeCredentials(body);
  if (!creds.ok) return refusals.bad(creds.error);
  const found = await callerFor(body, body.email !== undefined ? "email" : "login");
  if (!found.ok) return found.response;

  const { account } = found.caller;
  const upgraded = account ? await upgradeLegacy(account, password, creds.credentials) : null;
  if (!upgraded?.ok) {
    // No account by that login: the same bcrypt check's worth of time as a wrong password.
    if (!account) await burnPasswordCheck();
    found.caller.fail();
    return refusals.invalid();
  }
  found.caller.pass();
  const id = upgraded.account.id;
  await db.insert(memberEvents).values({ userId: id, actorId: id, kind: "upgraded", detail: "flux" });
  return json({ member: memberOf(upgraded.account), vault: vaultOf(upgraded.account) });
}
