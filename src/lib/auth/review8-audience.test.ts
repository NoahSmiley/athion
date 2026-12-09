// Review 8 PoC (scratch copy only). Run: node --import tsx --test src/lib/auth/review8-audience.test.ts
//
// POST /api/auth/flux/password (src/app/api/auth/flux/password/route.ts) is Flux's server asking,
// with its app secret: it checks only `oldAuthKey` against the FLUX verifier (callerFor ->
// checkKey(..., "flux")), then changePassword(account, readCredentials(body, "flux"), "flux"),
// which sets BOTH verifiers, the web one from `webKeyHash` as sent. Flux's server holds the member's
// fluxKey (it relays it at every sign-in and confirmation) and the app secret, and chooses
// `webKeyHash`. This test runs the same two functions on such a body.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { test } from "node:test";
import { credentialColumns, readCredentials } from "./accounts";
import { verifyKey } from "./auth-key";

const b64u = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");

test("R8-5. a fluxKey Flux's server relayed is enough for it to choose the member's athion.me key", async () => {
  // The server's own webKey, and the body it sends in place of the app's (oldAuthKey: the member's
  // fluxKey from any sign-in, which callerFor/checkKey accepts; the rest its own choice).
  const serversWebKey = randomBytes(32);
  const body = {
    salt: b64u(randomBytes(16)),
    kdf: { alg: "argon2id", m: 131072, t: 3, p: 1 },
    authKey: b64u(randomBytes(32)),
    webKeyHash: b64u(createHash("sha256").update(serversWebKey).digest()),
  };
  const creds = readCredentials(body, "flux");
  assert.ok(creds.ok);
  const columns = await credentialColumns(creds.credentials);
  // POST /api/auth/login on athion.me takes { login, authKey: <webKey> } and checks it with
  // checkKey(..., "web") -> verifyKey(webKey, webAuthKeyHash).
  const signsInOnAthion = await verifyKey(b64u(serversWebKey), columns.webAuthKeyHash);
  assert.equal(signsInOnAthion, false, "Flux's server now signs in to the member's athion.me account with a webKey of its own");
});
