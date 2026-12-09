// Review 10 PoC (scratch copy only). Run: node --test src/lib/review10-ratelimit.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkAppPasswordAttempt, recordAppPasswordFailure } from "./rate-limit.ts";

const hash = (s: string) => s.padEnd(43, "x").slice(0, 43);

/** A keyholder check as shared.ts callerFor makes it for a sealed computer, then the wrong key recorded. */
function wrongAsSealed(app: string, email: string, address: string, session: string, device: string): boolean {
  const limit = checkAppPasswordAttempt(app, email, address, hash(session), true, false, hash(device));
  if (!limit.ok) return false;
  recordAppPasswordFailure(app, email, hash(session), true, false, hash(device), address);
  return true;
}

test("R10-1. a stolen computer still in the account and ten computers it wrote in fill the keyholder cap: the owner's Mac can't confirm removing it", () => {
  const app = "flux-r10";
  const email = "alice@example.test";
  // The stolen laptop (sealed) and ten computers the thief wrote in with its backup key (each a
  // new id from sessions minted with the laptop's athion.me cookie, within the 10 a day unproven
  // sessions share), each from its own address: 11 x 10 wrong keys, over the keyholder cap of 100.
  let wrong = 0;
  for (let d = 0; d < 11; d++) {
    for (let i = 0; i < 10; i++) if (wrongAsSealed(app, email, `203.0.113.${d}`, `thief-${d}`, `planted-${d}`)) wrong++;
  }
  // The owner's Mac, sealed, from home, with no wrong key of its own: "Remove Stolen laptop".
  const mac = checkAppPasswordAttempt(app, email, "198.51.100.20", hash("mac-session"), true, false, hash("mac"));
  assert.equal(mac.ok, true, `after ${wrong} wrong keys from the thief's computers, the owner's Mac is refused for ${Math.round(mac.retryAfterMs / 60000)} minutes`);
});
