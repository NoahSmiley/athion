// /download/<app>/<platform>, run in-process with no release manifest on hand, so each app
// answers with its last known build (node --test reads its arguments as patterns, where
// [app] would be a set of letters, hence the stars):
//
//   node --import tsx --test "src/app/download/*/*/route.test.ts"

import assert from "node:assert/strict";
import { test } from "node:test";

process.env.RELEASES_DIR = "/nonexistent/athion-releases";
const { GET } = await import("./route");

const get = (app: string, platform: string) =>
  GET(new Request(`http://athion.test/download/${app}/${platform}`), { params: Promise.resolve({ app, platform }) });

test("an app or platform is found only among its own entries: a name every object inherits is not found", async () => {
  for (const [app, platform] of [
    ["toString", "mac"],
    ["__proto__", "mac"],
    ["constructor", "windows"],
    ["hasOwnProperty", "mac"],
    ["valueOf", "mac"],
    ["flux", "toString"],
    ["flux", "__proto__"],
    ["volumes", "constructor"],
    ["flux", "linux"],
    ["prime", "mac"],
  ]) {
    const res = await get(app, platform);
    assert.equal(res.status, 404, `${app}/${platform}`);
  }
});

test("a real app and platform still lead to its build", async () => {
  const flux = await get("flux", "mac");
  assert.equal(flux.status, 302);
  // The fallback version moves with each release; the shape of the link doesn't.
  assert.match(flux.headers.get("location") ?? "", /^https:\/\/athion\.me\/dl\/flux\/Flux_\d+\.\d+\.\d+_aarch64\.dmg$/);
  const volumes = await get("volumes", "windows");
  assert.equal(volumes.status, 302);
  assert.equal(volumes.headers.get("location"), "https://athion.me/dl/athion-music/Volumes_1.3.1_x64-setup.exe");
});
