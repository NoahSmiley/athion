// A small toolkit for drawing app screens in line, the way product shots compose
// real UI: a window behind, panels in front that hide what they cover, and real
// text typed in by the pen. Units are the app's own CSS pixels; y runs down.
import { type Kind, type Line, type Text, type V2, type V3, circ, clipOut, rrect, textLine } from "./geom";

type Item = { pts: V2[]; kind: Kind } | { x: number; y: number; t: Text };
type Rect = [number, number, number, number]; // x, y, w, h

export function layer() {
  const items: Item[] = [];
  const api = {
    items,
    line: (pts: V2[], kind: Kind = "d") => { items.push({ pts, kind }); return api; },
    box: (x: number, y: number, w: number, h: number, r = 0, kind: Kind = "d") => { items.push({ pts: r ? rrect(x, y, w, h, r, 4) : [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], kind }); return api; },
    dot: (x: number, y: number, r: number, kind: Kind = "d") => { items.push({ pts: circ(x, y, r, Math.max(12, Math.round(r * 3))), kind }); return api; },
    text: (x: number, y: number, s: string, size: number, o: Partial<Text> = {}) => { items.push({ x, y, t: { s, size, ...o } }); return api; },
  };
  return api;
}
export type Layer = ReturnType<typeof layer>;

const est = (t: Text) => t.s.length * t.size * (t.mono ? 0.6 : 0.52);

/** Flatten layers back to front. Each layer's `covers` hides whatever earlier layers drew under them. */
export function compose(stack: { layer: Layer; covers?: Rect[] }[]): Line[] {
  const out: Line[] = [];
  stack.forEach((entry, i) => {
    // Everything in front of this layer that covers something.
    const masks = stack.slice(i + 1).flatMap((e) => e.covers ?? []);
    const polys = masks.map(([x, y, w, h]) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]] as V2[]);
    for (const it of entry.layer.items) {
      if ("t" in it) {
        // Text runs until it meets a panel in front of it.
        const w = est(it.t), x0 = it.t.align === "center" ? it.x - w / 2 : it.t.align === "right" ? it.x - w : it.x;
        let s = it.t.s;
        for (const [mx, my, mw, mh] of masks) {
          const top = it.y - it.t.size, bottom = it.y + it.t.size * 0.25;
          if (bottom < my || top > my + mh) continue;
          if (x0 >= mx && x0 + 2 <= mx + mw) { s = ""; break; }
          if (x0 < mx && x0 + w > mx) {
            // It runs under the panel: keep the words that end before the panel's edge.
            const cut = s.slice(0, Math.max(0, Math.floor(((mx - 4 - x0) / w) * s.length)));
            s = cut.includes(" ") && cut.length < s.length ? cut.slice(0, cut.lastIndexOf(" ")) : cut;
          }
        }
        if (s.trim()) out.push(textLine(it.x, it.y, { ...it.t, s, align: s === it.t.s ? it.t.align : "left" }));
      } else {
        const runs = polys.length ? clipOut(it.pts, polys, 0.8) : [it.pts];
        for (const r of runs) out.push({ pts3: r.map(([x, y]) => [x, y, 0] as V3), kind: it.kind });
      }
    }
  });
  return out;
}

// Small glyphs drawn the way the apps' icon sets draw them.
export const glyph = {
  lock: (L: Layer, x: number, y: number, s = 1) => {
    L.box(x - 3.2 * s, y - 1.2 * s, 6.4 * s, 5 * s, 0.8 * s, "d");
    L.line(Array.from({ length: 9 }, (_, k) => { const a = Math.PI + (k / 8) * Math.PI; return [x + 2.1 * s * Math.cos(a), y - 1.2 * s + 2.6 * s * Math.sin(a)] as V2; }), "d");
    return L;
  },
  speaker: (L: Layer, x: number, y: number, s = 1, waves = 2) => {
    L.line([[x - 3 * s, y - 1.5 * s], [x - 1.5 * s, y - 1.5 * s], [x + 0.8 * s, y - 3.5 * s], [x + 0.8 * s, y + 3.5 * s], [x - 1.5 * s, y + 1.5 * s], [x - 3 * s, y + 1.5 * s], [x - 3 * s, y - 1.5 * s]], "d");
    for (let k = 1; k <= waves; k++) L.line(Array.from({ length: 7 }, (_, j) => { const a = -0.8 + (j / 6) * 1.6; return [x + 1.2 * s + 1.8 * k * s * Math.cos(a), y + 1.8 * k * s * Math.sin(a)] as V2; }), "f");
    return L;
  },
  check: (L: Layer, x: number, y: number, s = 1) => L.line([[x - 3 * s, y], [x - 1 * s, y + 2.2 * s], [x + 3.2 * s, y - 2.6 * s]], "d"),
  chevron: (L: Layer, x: number, y: number, s = 1) => L.line([[x - 2.4 * s, y - 1.2 * s], [x, y + 1.2 * s], [x + 2.4 * s, y - 1.2 * s]], "f"),
  search: (L: Layer, x: number, y: number, s = 1) => { L.dot(x - 0.6 * s, y - 0.6 * s, 2.6 * s, "f"); return L.line([[x + 1.3 * s, y + 1.3 * s], [x + 3.2 * s, y + 3.2 * s]], "f"); },
  hash: (L: Layer, x: number, y: number, s = 1) => {
    L.line([[x - 1 * s, y - 3 * s], [x - 2 * s, y + 3 * s]], "f").line([[x + 2 * s, y - 3 * s], [x + 1 * s, y + 3 * s]], "f");
    return L.line([[x - 3 * s, y - 1 * s], [x + 3 * s, y - 1 * s]], "f").line([[x - 3.4 * s, y + 1.2 * s], [x + 2.6 * s, y + 1.2 * s]], "f");
  },
  lights: (L: Layer, x: number, y: number) => { for (const k of [0, 1, 2]) L.dot(x + k * 11, y, 3.4, "f"); return L; },
};

/** Avatar: a circle with the person's initial, as the apps draw a missing photo. */
export function avatar(L: Layer, x: number, y: number, r: number, name: string, ring = false) {
  L.dot(x, y, r, "d");
  if (ring) L.dot(x, y, r + 2.6, "o");
  L.text(x, y + r * 0.36, name[0].toUpperCase(), r * 0.95, { align: "center", weight: 500 });
  return L;
}

/** Wrap a paragraph into lines of at most `n` characters. */
export function wrap(s: string, n: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const w of s.split(" ")) {
    if ((cur + " " + w).trim().length > n) { out.push(cur.trim()); cur = w; } else cur += " " + w;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
