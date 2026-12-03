// Shared geometry for the plotted patent figures.

export type V2 = [number, number];
export type V3 = [number, number, number];
// o outline, d detail, f fine, m dimension or leader, c centre line (dash-dot).
export type Kind = "o" | "d" | "f" | "m" | "c";
// UI text inside a drawing: s is the text, size its height in the figure's own
// units (so it scales with the drawing), drawn at `at` once the pen gets there and
// revealed left to right as if typed. sans by default; mono for code and numbers.
export type Text = { s: string; size: number; align?: "left" | "center" | "right"; weight?: 400 | 500 | 600; mono?: boolean; alpha?: number };
export type Line = { pts3: V3[]; kind: Kind; label?: string; at?: V3; off?: V2; ticks?: boolean; small?: boolean; text?: Text; hidden?: boolean };
// A reference numeral on a curved leader. The pen numbers them from the figure's own
// number in list order (FIG. 3: 30, 32, 34...), so n is only a note for the reader of
// the code. d is the leader's end offset in screen pixels (default: down and to the
// right); up is the older shorthand for a short rise.
export type Callout = { from: V3; n?: string; up?: boolean; d?: V2 };
// frame: the visible window [x0, y0, x1, y1] in projected units. When set, the
// drawing is scaled to the frame and anything outside it is cut off, so panels can
// bleed off the edges the way product shots do. Callouts are not cut.
export type Fig = { lines: Line[]; proj: (p: V3) => V2; callouts: Callout[]; frame?: [number, number, number, number] };

export const TAU = Math.PI * 2;

export const rect = (x: number, y: number, w: number, h: number): V2[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];

export function rrect(x: number, y: number, w: number, h: number, r: number, n = 5): V2[] {
  const p: V2[] = [];
  const cs: [number, number, number][] = [[x + w - r, y + r, -0.25], [x + w - r, y + h - r, 0], [x + r, y + h - r, 0.25], [x + r, y + r, 0.5]];
  for (const [cx, cy, a0] of cs) for (let k = 0; k <= n; k++) { const a = (a0 + (k / n) * 0.25) * TAU; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  p.push(p[0]);
  return p;
}

export const circ = (cx: number, cy: number, r: number, n = 48): V2[] =>
  Array.from({ length: n + 1 }, (_, k) => [cx + r * Math.cos((k / n) * TAU), cy + r * Math.sin((k / n) * TAU)] as V2);

export function arc(cx: number, cy: number, r: number, a0: number, a1: number, n = 24): V2[] {
  return Array.from({ length: n + 1 }, (_, k) => { const a = a0 + ((a1 - a0) * k) / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as V2; });
}

export function bezier(p0: V2, p1: V2, p2: V2, p3: V2, n = 32): V2[] {
  const out: V2[] = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    out.push([a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]);
  }
  return out;
}

// An open polyline with its inner corners rounded (each corner cut r along both sides).
export function rounded(pts: V2[], r: number, n = 6): V2[] {
  const out: V2[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1], [x, y] = pts[i], [nx, ny] = pts[i + 1];
    const a = Math.hypot(x - px, y - py), b = Math.hypot(nx - x, ny - y), k = Math.min(r, a / 2, b / 2);
    const s: V2 = [x + ((px - x) * k) / a, y + ((py - y) * k) / a], e: V2 = [x + ((nx - x) * k) / b, y + ((ny - y) * k) / b];
    for (let j = 0; j <= n; j++) { const t = j / n, u = 1 - t; out.push([u * u * s[0] + 2 * u * t * x + t * t * e[0], u * u * s[1] + 2 * u * t * y + t * t * e[1]]); }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// An arrow from a to b: the shaft and an open head.
export function arrow(a: V2, b: V2, head = 4): V2[][] {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l;
  const w = head * 0.45;
  return [[a, b], [[b[0] - ux * head - uy * w, b[1] - uy * head + ux * w], b, [b[0] - ux * head + uy * w, b[1] - uy * head - ux * w]]];
}

// Axonometric view: turn th about the vertical, then tilt ph toward the viewer.
// Screen y grows downward; world y is up and world -z runs away from the viewer.
export function axo(th: number, ph: number): (p: V3) => V2 {
  const ct = Math.cos(th), st = Math.sin(th), cp = Math.cos(ph), sp = Math.sin(ph);
  return ([x, y, z]) => { const x1 = x * ct + z * st, z1 = -x * st + z * ct; return [x1, -(y * cp - z1 * sp)]; };
}

// Small deterministic noise for figures that need irregularity (text line lengths, hiss).
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function inside(p: V2, poly: V2[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

// Hidden-line pass for a 2D polyline: keep only the runs that fall outside every mask.
export function clipOut(pts: V2[], masks: V2[][], step = 0.6): V2[][] {
  const dense: V2[] = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const [ax, ay] = pts[k], [bx, by] = pts[k + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let j = 0; j < n; j++) dense.push([ax + ((bx - ax) * j) / n, ay + ((by - ay) * j) / n]);
  }
  dense.push(pts[pts.length - 1]);
  const runs: V2[][] = [];
  let cur: V2[] = [];
  for (const p of dense) {
    if (masks.some((m) => inside(p, m))) { if (cur.length > 1) runs.push(cur); cur = []; }
    else cur.push(p);
  }
  if (cur.length > 1) runs.push(cur);
  return runs;
}

// A line of UI text at (x, y) in a flat (y-down) figure. The pen spends time on it
// in proportion to its length, so text types in as the drawing goes.
export function textLine(x: number, y: number, t: Text): Line {
  const w = t.s.length * t.size * (t.mono ? 0.6 : 0.52), x0 = t.align === "center" ? x - w / 2 : t.align === "right" ? x - w : x;
  return { pts3: [[x0, y, 0], [x0 + w, y, 0]], kind: "f", hidden: true, at: [x, y, 0], text: t };
}
