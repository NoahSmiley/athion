import type { Action } from "@/lib/pages";

// The desktop builds behind /download/<app>/<platform>. The Mac build is for
// Apple silicon; Intel Macs send the same User-Agent, so nothing tries to tell
// them apart.
export type Platform = "mac" | "windows";

const NAMES: Record<Platform, string> = { mac: "Mac", windows: "Windows" };

// The visitor's desktop platform, from their browser's User-Agent, or null for
// phones, tablets, Linux and anything unrecognised, who are offered every
// download. iOS browsers carry tokens no Mac browser sends, and they rule a Mac
// string out: Chrome on an iPad asking for the desktop site sends Safari's Mac
// string plus CriOS. Safari on an iPad sends the Mac string word for word; the
// page tells it apart by its touch screen (see arrange).
export function platformOf(ua: string | null | undefined): Platform | null {
  if (!ua || /iPhone|iPad|iPod|CriOS|FxiOS|EdgiOS|Mobile\//.test(ua)) return null;
  if (ua.includes("Macintosh")) return "mac";
  if (ua.includes("Windows NT")) return "windows";
  return null;
}

// A page action as one visitor sees it. `on` limits it to touch screens, or to
// screens without touch.
export type Shown = { a: Action; look: "primary" | "secondary" | "quiet"; on?: "touch" | "no-touch" };

// A page's actions arranged for the visitor's platform: their own download is
// the one button and each other platform a quiet "Also for ..." link. Everyone
// else sees the actions as listed, every one a button and the first primary.
// No Mac has a touch screen, so a Mac User-Agent on one is an iPad: for Macs the
// other downloads also stay as plain buttons that only touch screens show, in
// place of the quiet links, which touch screens hide. Nothing swaps after load.
export function arrange(actions: Action[], platform: Platform | null): Shown[] {
  const own = platform ? actions.find((a) => a.platform === platform) : undefined;
  if (!own) return actions.map((a, i) => ({ a, look: i === 0 ? "primary" : "secondary" }));
  const shown: Shown[] = [{ a: own, look: "primary" }];
  for (const a of actions) if (!a.platform) shown.push({ a, look: "secondary" });
  for (const a of actions) {
    if (!a.platform || a === own) continue;
    const also = { ...a, label: `Also for ${NAMES[a.platform]}` };
    if (platform === "mac") shown.push({ a, look: "secondary", on: "touch" }, { a: also, look: "quiet", on: "no-touch" });
    else shown.push({ a: also, look: "quiet" });
  }
  return shown;
}
