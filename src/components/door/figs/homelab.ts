// The Homelab page's figures: the whole 42U cabinet in front elevation with the
// network units enlarged beside it, the containers that run on the server, and the
// path a request takes from the internet to the rack. Rack positions and face
// layouts follow the rack plan (src/lib/rack); no device carries a name or label.
import { type Callout, type Fig, type Kind, type Line, type V2, type V3, arc, arrow, circ, rect, rounded, rrect } from "./geom";

// Figures laid out in mm (or diagram units), y down, drawn as is.
function sheet() {
  const lines: Line[] = [];
  const add = (pts: V2[], kind: Kind, extra: Partial<Line> = {}) => lines.push({ pts3: pts.map(([x, y]) => [x, y, 0] as V3), kind, ...extra });
  return { lines, add };
}
const flat = (p: V3): V2 => [p[0], p[1]];
const shift = (pts: V2[], dx: number, dy: number, k = 1): V2[] => pts.map(([x, y]) => [dx + x * k, dy + y * k]);

// Rack facts (mm): one U, the 19-inch face with its ears, the body behind it.
const U = 44.45, EARS = 482.6, BODY = 442.4;

// The small round display every UniFi unit carries at its left end.
function display(x: number, y: number): V2[][] {
  return [
    rrect(x, y, 21.5, 22.5, 2.2), circ(x + 10.75, y + 11.25, 4.4, 24),
    [[x + 10.75, y + 1.5], [x + 10.75, y + 6.6]], [[x + 10.75, y + 15.9], [x + 10.75, y + 21]],
    [[x + 1.4, y + 11.25], [x + 6.1, y + 11.25]], [[x + 15.4, y + 11.25], [x + 20.1, y + 11.25]],
  ];
}
// Port centres from the rack plan's FACE data: three groups of eight across the face.
const portX = (i: number) => BODY / 2 + [-126.87, -9.61, 107.64][Math.floor(i / 8)] + ((i % 8) - 3.5) * 14.25;

// Front faces in mm from the face's top-left (x across the 442.4 body), polylines only.
type Face = { h: number; parts: (fine: boolean) => [V2[], Kind][] };
const FACES: Record<string, Face> = {
  pdu: { h: 43.7, parts: () => [
    [rrect(330, 12, 52, 19.5, 2), "d"],
    ...[0, 1, 2].map((k) => [rect(336 + k * 14.5, 16, 10.5, 11.5), "f"] as [V2[], Kind]),
    [circ(400, 21.8, 2.6, 16), "d"],
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => [rrect(40 + k * 26, 14.5, 4, 15, 2, 2), "f"] as [V2[], Kind]),
  ] },
  pp: { h: 43.7, parts: () => Array.from({ length: 24 }, (_, i) => [rect(portX(i) - 5.6, 16, 11.2, 12.5), "d"] as [V2[], Kind]) },
  sw: { h: 43.7, parts: (fine) => [
    ...display(4, 11).map((p) => [p, "d"] as [V2[], Kind]).slice(0, fine ? 6 : 1),
    ...Array.from({ length: 24 }, (_, i) => [rect(portX(i) - 6.1, 21.3, 12.2, 12.6), "d"] as [V2[], Kind]),
    [rect(386.8, 25.8, 15.6, 12.3), "d"], [rect(404.4, 25.8, 15.6, 12.3), "d"],
    [[[33.6, 3.2], [425, 3.2]], "f"],
  ] },
  udm: { h: 43.7, parts: (fine) => [
    ...display(4, 8.4).map((p) => [p, "d"] as [V2[], Kind]).slice(0, fine ? 6 : 1),
    [rect(178, 7.3, 106.8, 29.1), "d"], [[[186, 13], [186, 30.6]], "f"],
    ...Array.from({ length: 8 }, (_, i) => [rect(300 + (i % 4) * 16.6, i < 4 ? 9.5 : 23, 14, 12), "d"] as [V2[], Kind]),
    [rect(383, 23.5, 14, 12.3), "d"], [rect(402.8, 10, 16, 11.3), "d"], [rect(402.8, 25.6, 16, 11.3), "d"],
  ] },
  uci: { h: 43.7, parts: (fine) => [
    ...display(4.9, 8.4).map((p) => [p, "d"] as [V2[], Kind]).slice(0, fine ? 6 : 1),
    [rect(383, 25.2, 14, 12.5), "d"],
  ] },
  // SilverStone RM44 and RM51 fronts: pull handles at both ends, a grille across the middle.
  rm44: { h: 176, parts: (fine) => pcFace(176, fine) },
  rm51: { h: 220, parts: (fine) => pcFace(220, fine) },
};
function pcFace(h: number, fine: boolean): [V2[], Kind][] {
  const out: [V2[], Kind][] = [
    [rrect(8, 18, 12, h - 36, 6, 4), "d"], [rrect(BODY - 20, 18, 12, h - 36, 6, 4), "d"],
    [rrect(46, 16, BODY - 132, h - 32, 3, 3), "d"],
    [circ(BODY - 56, 26, 4.2, 18), "d"], [rect(BODY - 62, 40, 12, 5), "f"], [rect(BODY - 62, 50, 12, 5), "f"],
  ];
  const step = fine ? 9 : 18;
  for (let y = 16 + step; y < h - 16; y += step) out.push([[[52, y], [BODY - 92, y]], "f"]);
  return out;
}

// The installed units, top down, from the plan: [top U, face].
const INSTALLED: [number, string][] = [[1, "pdu"], [2, "pp"], [3, "sw"], [4, "udm"], [5, "uci"], [6, "rm44"], [10, "rm44"], [14, "rm51"]];
const UNITS_OF: Record<string, number> = { pdu: 1, pp: 1, sw: 1, udm: 1, uci: 1, rm44: 4, rm51: 5 };

// A unit's face placed with its body's left edge at x and the top of its allotted U at y:
// the outline, the ears and the face parts, scaled by k.
function unit(add: (p: V2[], k: Kind) => void, face: string, x: number, y: number, k: number, fine: boolean) {
  const f = FACES[face], slot = UNITS_OF[face] * U, top = y + ((slot - f.h) / 2) * k, ear = (EARS - BODY) / 2;
  add(shift(rect(-ear, 0, EARS, f.h), x, top, k), "o");
  add(shift([[0, 0], [0, f.h]], x, top, k), "d"); add(shift([[BODY, 0], [BODY, f.h]], x, top, k), "d");
  for (const ex of [-ear / 2, BODY + ear / 2]) for (const ey of f.h > 60 ? [14, f.h - 14] : [f.h / 2]) add(shift(circ(ex, ey, 2.4, 12), x, top, k), "f");
  for (const [p, kind] of f.parts(fine)) add(shift(p, x, top, k), kind);
}

// FIG. The cabinet: front elevation through the glass door, a rack-unit scale down
// the left, and the five network units enlarged to the right.
export function figCabinet(): Fig {
  const { lines, add } = sheet();
  const CW = 610, TOPB = 70, SPAN = 42 * U, CH = TOPB + SPAN + 54;
  const uy = (u: number) => TOPB + (u - 1) * U; // top of rack unit u (1 = top)
  // Frame, door, glass, handle, feet.
  add(rect(0, 0, CW, CH), "o");
  add(rrect(10, 10, CW - 20, CH - 20, 4, 3), "d");
  add(rrect(40, 40, CW - 80, CH - 80, 3, 3), "d");
  add(rrect(CW - 31, 880, 10, 190, 5, 4), "d");
  for (const fx of [24, CW - 66]) { add(rect(fx, CH, 42, 10), "o"); add([[fx + 21, CH + 10], [fx + 21, CH + 22]], "d"); add([[fx + 9, CH + 22], [fx + 33, CH + 22]], "d"); }
  for (const o of [0, 26, 52]) add([[60, 1560 + o + 160], [60 + 160 + o, 1560 + o]], "f");
  // Rails, seen in the empty units below the equipment, with a hole per unit.
  const rail = (CW - EARS) / 2, filled = uy(19);
  for (const rx of [rail, CW - rail - 15.9]) {
    add([[rx, filled], [rx, TOPB + SPAN], [rx + 15.9, TOPB + SPAN], [rx + 15.9, filled]], "d");
    for (let u = 19; u <= 42; u++) add(rect(rx + 4.5, uy(u) + U / 2 - 3.5, 7, 7), "f");
  }
  // The equipment.
  const bx = (CW - BODY) / 2;
  for (const [u, face] of INSTALLED) unit((p, k) => add(p, k), face, bx, uy(u), 1, false);
  // Rack-unit scale: a tick per unit, longer every five, numbered every five.
  const sx = -34;
  add([[sx, TOPB], [sx, TOPB + SPAN]], "m");
  for (let u = 0; u <= 42; u++) add([[sx, TOPB + u * U], [sx - (u % 5 === 0 ? 14 : 7), TOPB + u * U]], "m");
  for (const u of [1, 5, 10, 15, 20, 25, 30, 35, 40]) {
    const y = uy(u) + U / 2;
    add([[sx - 0.01, y], [sx, y]], "m", { label: String(u), at: [sx - 30, y, 0], off: [0, 0], small: true });
  }
  // The network units (U1 to U5) ringed, and drawn again at two and a half times.
  const ring: V2[] = Array.from({ length: 73 }, (_, i) => { const a = (i / 72) * Math.PI * 2; return [CW / 2 + Math.cos(a) * 330, uy(3) + U / 2 + Math.sin(a) * 175]; });
  add(ring, "c");
  const K = 2.8, dx = CW + 480, dy = 40;
  for (const [u, face] of INSTALLED.slice(0, 5)) unit((p, k) => add(p, k), face, dx + (EARS - BODY) / 2 * K, dy + (u - 1) * U * K, K, true);
  add([[CW / 2 + 330, uy(3) + U / 2], [dx - 40, dy + 2.5 * U * K]], "c");
  // Dimension: the cabinet's width.
  add([[0, CH + 30], [0, CH + 62]], "m"); add([[CW, CH + 30], [CW, CH + 62]], "m");
  add([[0, CH + 54], [CW, CH + 54]], "m", { label: "610", at: [CW / 2, CH + 54, 0], off: [0, 14], ticks: true });
  // And the enlarged face's width.
  const ex0 = dx, ex1 = dx + EARS * K, ey = dy + 5 * U * K;
  add([[ex0, ey + 12], [ex0, ey + 60]], "m"); add([[ex1, ey + 12], [ex1, ey + 60]], "m");
  add([[ex0, ey + 50], [ex1, ey + 50]], "m", { label: "482.6", at: [(ex0 + ex1) / 2, ey + 50, 0], off: [0, 14], ticks: true });
  const callouts: Callout[] = [
    { from: [bx + BODY - 30, uy(6) + 2 * U, 0], d: [44, 62] }, // the server
    { from: [bx + BODY - 30, uy(14) + 2.5 * U, 0], d: [44, 62] }, // the 5U chassis
    { from: [CW - 40, 1480, 0], d: [44, 44] }, // the glass door
  ];
  return { lines, proj: flat, callouts };
}

// Tiny glyphs for the containers: what each one serves, drawn instead of a name.
const GLYPHS: ((cx: number, cy: number) => V2[][])[] = [
  // web: a browser window
  (x, y) => [rrect(x - 15, y - 10, 30, 20, 2, 2), [[x - 15, y - 4.5], [x + 15, y - 4.5]], circ(x - 11.5, y - 7.3, 0.9, 8), circ(x - 8.5, y - 7.3, 0.9, 8)],
  // database: a cylinder
  (x, y) => {
    const el = (cy: number, half: boolean): V2[] => Array.from({ length: 25 }, (_, i) => { const a = (half ? Math.PI : Math.PI * 2) * (i / 24); return [x + Math.cos(a) * 12, cy + Math.sin(a) * 3.6]; });
    return [el(y - 9, false), [[x - 12, y - 9], [x - 12, y + 9]], [[x + 12, y - 9], [x + 12, y + 9]], el(y + 9, true), el(y, true)];
  },
  // film: a screen with a play mark
  (x, y) => [rrect(x - 15, y - 10, 30, 19, 2, 2), [[x - 3.5, y - 4.5], [x + 4.5, y - 0.5], [x - 3.5, y + 3.5], [x - 3.5, y - 4.5]], [[x - 6, y + 12], [x + 6, y + 12]]],
  // books: an open book
  (x, y) => [[[x, y - 6], [x - 4, y - 8.5], [x - 15, y - 8.5], [x - 15, y + 8], [x - 4, y + 8], [x, y + 10]], [[x, y - 6], [x + 4, y - 8.5], [x + 15, y - 8.5], [x + 15, y + 8], [x + 4, y + 8], [x, y + 10]], [[x, y - 6], [x, y + 10]]],
  // music: level bars
  (x, y) => [4, 9, 13, 7, 11, 5].map((h, i) => [[x - 12.5 + i * 5, y + 7], [x - 12.5 + i * 5, y + 7 - h * 1.1]] as V2[]),
  // sync: two arrows chasing round a circle
  (x, y) => [arc(x, y, 9, 0.35, 2.9, 14), arc(x, y, 9, 3.5, 6.05, 14), [[x - 9.8, y - 0.2], [x - 8.8, y + 3.2], [x - 5.8, y + 1.7]], [[x + 9.8, y + 0.2], [x + 8.8, y - 3.2], [x + 5.8, y - 1.7]]],
  // build: a gear
  (x, y) => [circ(x, y, 6.5, 24), circ(x, y, 2.4, 12), ...Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return [[x + Math.cos(a) * 6.5, y + Math.sin(a) * 6.5], [x + Math.cos(a) * 10, y + Math.sin(a) * 10]] as V2[]; })],
  // git: a branch
  (x, y) => [circ(x - 6, y - 8, 2.2, 12), circ(x - 6, y + 8, 2.2, 12), circ(x + 7, y - 3, 2.2, 12), [[x - 6, y - 5.8], [x - 6, y + 5.8]], [[x + 7, y - 0.8], [x + 7, y + 1], [x + 4, y + 4], [x - 4, y + 6.5]]],
  // status: a pulse
  (x, y) => [[[x - 15, y + 1], [x - 7, y + 1], [x - 4, y - 7], [x, y + 8], [x + 3, y - 2], [x + 5, y + 1], [x + 15, y + 1]]],
];

// A simple globe: outline, central meridian, two meridian ellipses, equator and two parallels.
function globe(add: (p: V2[], k: Kind) => void, cx: number, cy: number, r: number) {
  add(circ(cx, cy, r, 64), "o");
  add([[cx, cy - r], [cx, cy + r]], "d");
  for (const k of [0.42, 0.78]) add(Array.from({ length: 49 }, (_, i) => { const a = (i / 48) * Math.PI * 2; return [cx + Math.cos(a) * r * k, cy + Math.sin(a) * r] as V2; }), "d");
  add([[cx - r, cy], [cx + r, cy]], "d");
  for (const t of [-0.5, 0.5]) { const yy = cy + t * r, w = Math.sqrt(1 - t * t) * r; add([[cx - w, yy], [cx + w, yy]], "f"); }
}

// Both ends of a link get a head: traffic runs both ways.
function link(add: (p: V2[], k: Kind) => void, pts: V2[], r = 10, head = 7) {
  const path = rounded(pts, r);
  add(path, "d");
  const [, h1] = arrow(path[path.length - 2], path[path.length - 1], head);
  const [, h0] = arrow(path[1], path[0], head);
  add(h1, "d"); add(h0, "d");
}

// FIG. What runs on the server: one machine split into containers, one job each,
// wired through the switch to the internet.
export function figContainers(): Fig {
  const { lines, add } = sheet();
  const BW = 380, BH = 300;
  add(rrect(0, 0, BW, BH, 10, 6), "o");
  // The host underneath: a band along the bottom, vented.
  add([[12, BH - 40], [BW - 12, BH - 40]], "d");
  for (let x = 24; x < BW - 20; x += 9) add([[x, BH - 30], [x, BH - 18]], "f");
  // Nine containers.
  const cw = 104, ch = 70, gx = 16, gy = 14, x0 = (BW - 3 * cw - 2 * gx) / 2, y0 = 20;
  GLYPHS.forEach((g, i) => {
    const x = x0 + (i % 3) * (cw + gx), y = y0 + Math.floor(i / 3) * (ch + gy);
    add(rrect(x, y, cw, ch, 4, 3), "d");
    add(circ(x + 8, y + 8, 1.6, 10), "f");
    for (const p of g(x + cw / 2, y + ch / 2 + 2)) add(p, "f");
  });
  // The switch, as a 1U face at small scale, and the globe.
  const sx = 520, sy = 188, k = 0.42;
  add(rect(sx, sy, BODY * k, 43.7 * k), "o");
  for (const [p, kind] of FACES.sw.parts(false)) add(shift(p, sx, sy, k), kind);
  globe(add, 840, 92, 62);
  link(add, [[BW + 4, 197], [sx - 4, 197]]);
  link(add, [[sx + BODY * k + 4, sy + 9], [700, sy + 9], [700, 92], [840 - 66, 92]], 14);
  const callouts: Callout[] = [
    { from: [BW - 6, 40, 0], d: [44, 12] }, // the server
    { from: [x0 + cw / 2 + 30, y0 + 2 * (ch + gy) + ch, 0], d: [30, 58] }, // a container
    { from: [sx + 60, sy + 43.7 * k, 0], d: [-20, 46] }, // the switch
    { from: [840 + 14, 92 + 60, 0], d: [12, 46] }, // the internet
  ];
  return { lines, proj: flat, callouts };
}

// FIG. How a request reaches the site: from the internet through the modem, the
// gateway and the switch to the server, which answers with its own certificate.
export function figPath(): Fig {
  const { lines, add } = sheet();
  const SX = 330, SY = 140, X0 = 270, Y0 = 170;
  const chain = ["uci", "udm", "sw", "rm44"];
  const at = (i: number): V2 => [X0 + i * SX, Y0 + i * SY];
  chain.forEach((face, i) => {
    const [x, y] = at(i), f = FACES[face], h = f.h;
    add(rect(0, 0, BODY, h).map(([px, py]) => [x + px, y + py] as V2), "o");
    for (const [p, kind] of f.parts(false)) add(shift(p, x, y), kind);
  });
  globe(add, 110, 110, 80);
  // Cables: down out of a port, across, and into the next unit from above.
  const into = (pts: V2[]) => {
    const path = rounded(pts, 16);
    add(path, "d");
    const [, head] = arrow(path[path.length - 2], path[path.length - 1], 9);
    add(head, "d");
  };
  const [m, g, s, v] = [at(0), at(1), at(2), at(3)];
  into([[194, 110], [m[0] + 390, 110], [m[0] + 390, m[1] - 4]]);
  into([[m[0] + 390, m[1] + 37.7], [m[0] + 390, m[1] + 92], [g[0] + 390, m[1] + 92], [g[0] + 390, g[1] - 4]]);
  into([[g[0] + 307, g[1] + 35], [g[0] + 307, g[1] + 92], [s[0] + 412, g[1] + 92], [s[0] + 412, s[1] - 4]]);
  into([[s[0] + portX(23), s[1] + 33.9], [s[0] + portX(23), s[1] + 92], [v[0] + 380, s[1] + 92], [v[0] + 380, v[1] - 4]]);
  // The lock: the server holds its own certificate.
  const lx = v[0] + BODY + 70, ly = v[1] + 70;
  add(rrect(lx - 22, ly, 44, 36, 4, 3), "o");
  add([[lx - 13, ly], [lx - 13, ly - 10], ...arc(lx, ly - 10, 13, Math.PI, Math.PI * 2, 20).slice(1), [lx + 13, ly]], "o");
  add(circ(lx, ly + 15, 3.6, 16), "d"); add([[lx, ly + 18.6], [lx, ly + 27]], "d");
  const callouts: Callout[] = [
    { from: [m[0] + 90, m[1] + 43.7, 0], d: [-30, 44] }, // modem
    { from: [g[0] + 90, g[1] + 43.7, 0], d: [-30, 44] }, // gateway
    { from: [s[0] + 90, s[1] + 43.7, 0], d: [-30, 44] }, // switch
    { from: [v[0] + BODY - 24, v[1] + 176, 0], d: [34, 30] }, // server
  ];
  return { lines, proj: flat, callouts };
}
