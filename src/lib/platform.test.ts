import assert from "node:assert/strict";
import test from "node:test";
import { pages } from "./pages";
import { arrange, platformOf, type Platform, type Shown } from "./platform";

const UA = {
  macSafari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  macChrome: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  macFirefox: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0",
  windowsEdge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  windowsChrome: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  windowsFirefox: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0",
  iPhoneSafari: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  iPhoneChrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  iPadMobileSite: "Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  // Chromium's docs/ios/user_agent.md: desktop mode is Desktop Safari's string plus CriOS.
  iPadChromeDesktop: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_13_5) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/85 Version/11.1.1 Safari/605.1.15",
  androidPhone: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  androidTablet: "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  linuxChrome: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  linuxFirefox: "Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0",
  chromeOS: "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

// What one kind of screen shows: [look, label, href] for each visible link.
function seen(shown: Shown[], screen: "touch" | "no-touch") {
  return shown.filter((s) => !s.on || s.on === screen).map((s) => [s.look, s.a.label, s.a.href]);
}
const flux = pages.flux;
const mac = ["primary", "Download for Mac", "/download/flux/mac"];
const windows = ["secondary", "Download for Windows", "/download/flux/windows"];

test("Macs in Safari, Chrome and Firefox are Macs", () => {
  for (const ua of [UA.macSafari, UA.macChrome, UA.macFirefox]) assert.equal(platformOf(ua), "mac", ua);
});

test("Windows in Edge, Chrome and Firefox is Windows", () => {
  for (const ua of [UA.windowsEdge, UA.windowsChrome, UA.windowsFirefox]) assert.equal(platformOf(ua), "windows", ua);
});

test("phones, tablets, Linux and unknown browsers get no platform", () => {
  for (const ua of [UA.iPhoneSafari, UA.iPhoneChrome, UA.iPadMobileSite, UA.iPadChromeDesktop, UA.androidPhone, UA.androidTablet, UA.linuxChrome, UA.linuxFirefox, UA.chromeOS, "curl/8.7.1", "", null, undefined]) {
    assert.equal(platformOf(ua), null, String(ua));
  }
});

test("a Mac gets one Mac button and a quiet link to Windows", () => {
  for (const actions of [flux.actions, flux.close.actions]) {
    assert.deepEqual(seen(arrange(actions, platformOf(UA.macSafari)), "no-touch"), [mac, ["quiet", "Also for Windows", "/download/flux/windows"]]);
  }
});

test("Windows gets one Windows button and a quiet link to the Mac, on any screen", () => {
  for (const actions of [flux.actions, flux.close.actions]) {
    const shown = arrange(actions, platformOf(UA.windowsEdge));
    assert.deepEqual(seen(shown, "no-touch"), [["primary", "Download for Windows", "/download/flux/windows"], ["quiet", "Also for Mac", "/download/flux/mac"]]);
    assert.deepEqual(seen(shown, "touch"), seen(shown, "no-touch"));
  }
});

test("phones, tablets and Linux get both downloads as buttons, as before", () => {
  for (const ua of [UA.iPhoneSafari, UA.iPadMobileSite, UA.iPadChromeDesktop, UA.androidPhone, UA.androidTablet, UA.linuxChrome]) {
    for (const screen of ["touch", "no-touch"] as const) assert.deepEqual(seen(arrange(flux.actions, platformOf(ua)), screen), [mac, windows]);
  }
});

test("an iPad asking for the desktop site sends a Mac's User-Agent; its touch screen still gets both buttons", () => {
  // Safari on iPadOS sends exactly the Mac string, so the server takes it for a Mac.
  assert.equal(platformOf(UA.macSafari), "mac");
  assert.deepEqual(seen(arrange(flux.actions, "mac"), "touch"), [mac, windows]);
});

test("every Flux download is tagged with the platform its link serves", () => {
  for (const a of [...flux.actions, ...flux.close.actions]) {
    assert.ok(a.platform, a.label);
    assert.equal(a.href, `/download/flux/${a.platform}`);
    assert.equal(a.label, `Download for ${a.platform === "mac" ? "Mac" : "Windows"}`);
  }
});

test("pages without tagged downloads keep their actions as listed on every platform", () => {
  for (const page of Object.values(pages)) {
    for (const actions of [page.actions, page.close.actions]) {
      if (actions.some((a) => a.platform)) continue;
      const listed = actions.map((a, i) => [i === 0 ? "primary" : "secondary", a.label, a.href]);
      for (const p of ["mac", "windows", null] as (Platform | null)[]) {
        for (const screen of ["touch", "no-touch"] as const) assert.deepEqual(seen(arrange(actions, p), screen), listed, `${page.slug} ${p}`);
      }
    }
  }
});
