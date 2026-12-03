// More of Volumes, each figure made for one place on the site: the cover of the home
// page's featured tile (a record, headphones and a book), the quality badge seen in a
// detail view, a page turned by the narrator, bit-perfect playback through a desktop DAC,
// and the reader setting a book as it was printed. Device sizes are Apple's, in mm.
import { type Callout, type Fig, type Kind, type Line, type V2, type V3, TAU, arc, arrow, axo, bezier, circ, clipOut, inside, rounded, rrect } from "./geom";

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const flat = (p: V3): V2 => [p[0], p[1]];

// Figures laid out directly in screen units (mm, y down), with optional hidden-line masks.
function sheet() {
  const lines: Line[] = [];
  let masks: V2[][] = [];
  const add = (pts: V2[], kind: Kind, extra: Partial<Line> = {}) => {
    const runs = masks.length ? clipOut(pts, masks, 0.7) : [pts];
    for (const r of runs) lines.push({ pts3: r.map(([x, y]) => [x, y, 0] as V3), kind, ...extra });
  };
  const behind = (m: V2[][]) => { masks = m; };
  const dimX = (x1: number, x2: number, from: number, y: number, label: string) => {
    const s = Math.sign(y - from);
    add([[x1, from + s * 3], [x1, y + s * 5]], "m"); add([[x2, from + s * 3], [x2, y + s * 5]], "m");
    add([[x1, y], [x2, y]], "m", { label, at: [(x1 + x2) / 2, y, 0], off: [0, s * 14], ticks: true });
  };
  const dimY = (y1: number, y2: number, from: number, x: number, label: string) => {
    const s = Math.sign(x - from);
    add([[from + s * 3, y1], [x + s * 5, y1]], "m"); add([[from + s * 3, y2], [x + s * 5, y2]], "m");
    add([[x, y1], [x, y2]], "m", { label, at: [x, (y1 + y2) / 2, 0], off: [s * 24, 0], ticks: true });
  };
  return { lines, add, behind, dimX, dimY };
}

// The runs of a polyline that fall inside a polygon (the opposite of clipOut).
function clipIn(pts: V2[], poly: V2[], step = 0.6): V2[][] {
  const dense: V2[] = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const [ax, ay] = pts[k], [bx, by] = pts[k + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let j = 0; j < n; j++) dense.push([ax + ((bx - ax) * j) / n, ay + ((by - ay) * j) / n]);
  }
  dense.push(pts[pts.length - 1]);
  const runs: V2[][] = [];
  let cur: V2[] = [];
  for (const p of dense) {
    if (inside(p, poly)) cur.push(p);
    else { if (cur.length > 1) runs.push(cur); cur = []; }
  }
  if (cur.length > 1) runs.push(cur);
  return runs;
}

function hull(points: V2[]): V2[] {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: V2, a: V2, b: V2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: V2[] = [], hi: V2[] = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  const h = lo.slice(0, -1).concat(hi.slice(0, -1));
  return [...h, h[0]];
}

// Player glyphs: pause bars and a pair of skip triangles, centred on (cx, cy), size s.
function pause(cx: number, cy: number, s: number): V2[][] {
  return [rrect(cx - 1.5 * s, cy - 1.8 * s, 1 * s, 3.6 * s, 0.25 * s, 2), rrect(cx + 0.5 * s, cy - 1.8 * s, 1 * s, 3.6 * s, 0.25 * s, 2)];
}
function skip(cx: number, cy: number, s: number, dir: 1 | -1): V2[][] {
  const t = (x0: number): V2[] => [[x0, cy - 1.4 * s], [x0 + dir * 2 * s, cy], [x0, cy + 1.4 * s], [x0, cy - 1.4 * s]];
  return [t(cx - dir * 2 * s), t(cx)];
}

// FIG. The cover of Volumes: a record half out of its sleeve, a pair of headphones
// standing on their cups, and a closed hardcover, on one table.
export function figVolumesCover(): Fig {
  const th = -0.52, P = axo(th, 0.62), st = Math.sin(th), ct = Math.cos(th);
  const lines: Line[] = [];
  let masks: V2[][] = [];
  const out = (pts: V2[], kind: Kind) => {
    const runs = masks.length ? clipOut(pts, masks, 0.8) : [pts];
    for (const r of runs) lines.push({ pts3: r.map(([x, y]) => [x, y, 0] as V3), kind });
  };
  // An object's own frame: x across, y up, z toward the viewer, turned by a about the vertical.
  const at = (ox: number, oz: number, a: number) => ([x, y, z]: V3): V2 => P([ox + x * Math.cos(a) - z * Math.sin(a), y, oz + x * Math.sin(a) + z * Math.cos(a)]);
  const faces = (a: number, nx: number, nz: number) => { const wx = nx * Math.cos(a) - nz * Math.sin(a), wz = nx * Math.sin(a) + nz * Math.cos(a); return -wx * st + wz * ct > 0; };
  // A box: its top face, and the edges of whichever side faces turn toward the viewer.
  const box = (T: (p: V3) => V2, a: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, kind: Kind, top = true) => {
    if (top) out([T([x0, y1, z0]), T([x1, y1, z0]), T([x1, y1, z1]), T([x0, y1, z1]), T([x0, y1, z0])], kind);
    const sides: [number, number, V3[]][] = [
      [0, 1, [[x0, 0, z1], [x1, 0, z1]]], [1, 0, [[x1, 0, z1], [x1, 0, z0]]],
      [0, -1, [[x1, 0, z0], [x0, 0, z0]]], [-1, 0, [[x0, 0, z0], [x0, 0, z1]]],
    ];
    for (const [nx, nz, [p, q]] of sides) {
      if (!faces(a, nx, nz)) continue;
      out([T([p[0], y1, p[2]]), T([p[0], y0, p[2]]), T([q[0], y0, q[2]]), T([q[0], y1, q[2]])], kind);
    }
  };
  const corners = (T: (p: V3) => V2, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
    [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z) => T([x, y, z]))));

  // The book, nearest: boards over a page block, the leaves showing on two sides.
  const ba = 0.32, B = at(262, 178, ba), BW = 78, BL = 117;
  box(B, ba, -BW, BW, 29, 32, -BL, BL, "o");
  box(B, ba, -BW, BW - 3, 3, 29, -BL + 3, BL - 3, "o", false);
  box(B, ba, -BW, BW, 0, 3, -BL, BL, "o", false);
  for (const y of [8.5, 14, 19.5, 25]) {
    if (faces(ba, 0, 1)) out([B([-BW, y, BL - 3]), B([BW - 3, y, BL - 3])], "f");
    if (faces(ba, 1, 0)) out([B([BW - 3, y, BL - 3]), B([BW - 3, y, -BL + 3])], "f");
  }
  out([B([-BW + 9, 32, -BL]), B([-BW + 9, 32, BL])], "f"); // the hinge line beside the spine
  masks = [hull(corners(B, -BW, BW, 0, 32, -BL, BL))];

  // The record, sliding out of its sleeve: the sleeve lies over the half still inside.
  const sa = 0.1, S = at(-210, 40, sa), SW = 157;
  box(S, sa, -SW, SW, 0, 3, -SW, SW, "o");
  out([S([-SW + 22, 3, -SW + 22]), S([SW - 22, 3, -SW + 22]), S([SW - 22, 3, SW - 22]), S([-SW + 22, 3, SW - 22]), S([-SW + 22, 3, -SW + 22])], "f");
  const sleeve = hull(corners(S, -SW, SW, 0, 3, -SW, SW));
  const rec = (r: number, n = 120): V2[] => Array.from({ length: n + 1 }, (_, k) => S([138 + r * Math.cos((k / n) * TAU), 1.5, -4 + r * Math.sin((k / n) * TAU)]));
  const under = [...masks, sleeve];
  for (const r of clipOut(rec(151), under, 0.8)) lines.push({ pts3: r.map(([x, y]) => [x, y, 0] as V3), kind: "o" });
  for (const [rr, k] of [[143, "f"], [128, "f"], [112, "f"], [96, "f"], [51, "d"], [3.6, "d"]] as [number, Kind][])
    for (const r of clipOut(rec(rr, rr < 10 ? 20 : 96), under, 0.8)) lines.push({ pts3: r.map(([x, y]) => [x, y, 0] as V3), kind: k });
  masks = [...masks, hull([...sleeve, ...rec(151)])];

  // The headphones, furthest back, standing on their cups.
  const ha = -0.18, Hh = at(175, -215, ha), CX = 88, CT = 32, CY = 54, CZ = 43;
  const oval = (x: number, s = 1, n = 64): V3[] => Array.from({ length: n + 1 }, (_, k) => [x, CY + CY * s * Math.sin((k / n) * TAU), CZ * s * Math.cos((k / n) * TAU)] as V3);
  for (const side of [-1, 1]) {
    const inner = side * (CX - CT / 2), outer = side * (CX + CT / 2);
    const a = oval(inner).map(Hh), b = oval(outer).map(Hh);
    out(hull([...a, ...b]), "o");
    // The face toward the viewer: the ear pad on the far cup, the shell on the near one.
    const shownX = faces(ha, side, 0) ? outer : inner;
    out(oval(shownX).map(Hh), "d");
    out(oval(shownX, shownX === inner ? 0.6 : 0.72).map(Hh), shownX === inner ? "d" : "f");
    // The slider out of the top of the cup.
    out([Hh([side * CX - 3, CY * 2 - 2, 0]), Hh([side * CX - 3, CY * 2 + 22, 0])], "d");
    out([Hh([side * CX + 3, CY * 2 - 2, 0]), Hh([side * CX + 3, CY * 2 + 22, 0])], "d");
  }
  const band = (z: number, grow: number, n = 64): V2[] => Array.from({ length: n + 1 }, (_, k) => {
    const a = Math.PI + (k / n) * Math.PI;
    return Hh([(CX + grow) * Math.cos(a), CY * 2 + 22 - (118 + grow) * Math.sin(a), z]);
  });
  out(band(15, 0), "o"); out(band(-15, 0), "o"); out(band(0, -7), "d");
  for (const side of [-1, 1]) out([Hh([side * CX, CY * 2 + 22, 15]), Hh([side * CX, CY * 2 + 22, -15])], "o");

  const callouts: Callout[] = [
    { from: [...S([138 + 151 * Math.cos(1.1), 1.5, -4 + 151 * Math.sin(1.1)]), 0] as V3, n: "record", d: [-14, 30] },
    { from: [...Hh([-(CX + CT / 2), CY * 1.3, 0]), 0] as V3, n: "headphones", d: [-16, -22] },
    { from: [...B([BW, 16, 30]), 0] as V3, n: "book", d: [16, 26] },
  ];
  return { lines, proj: flat, callouts };
}

// FIG. The quality badge: the player on the phone, the badge ringed, and a detail view
// of it beside the phone at about five times: the check, and the file's bit depth and
// sample rate read off the badge.
export function figBadge(): Fig {
  const { lines, add } = sheet();
  const W = 71.9, H = 150, cx = W / 2, m = 7;
  const phone: [V2[], Kind][] = [];
  const P = (pts: V2[], kind: Kind) => phone.push([pts, kind]);
  P(rrect(0, 0, W, H, 11.5, 8), "o");
  P(rrect(2.1, 2.1, W - 4.2, H - 4.2, 9.5, 8), "d");
  P(rrect(cx - 9.8, 5.6, 19.6, 5.8, 2.9, 4), "d");
  const ct = 19, cw = W - 2 * m;
  P(rrect(m, ct, cw, cw, 2.4, 4), "d");
  for (const r of [7, 15, 23]) P(circ(m + cw / 2, ct + cw / 2, r, 48), "f");
  const ty = ct + cw + 8;
  P([[m, ty], [m + 36, ty]], "d"); P([[m, ty + 4.4], [m + 22, ty + 4.4]], "f");
  // The badge, under the artist.
  const bx = m, by = ty + 8.6, bw = 18, bh = 5.4;
  P(rrect(bx, by, bw, bh, bh / 2, 4), "d");
  P([[bx + 2.6, by + 2.8], [bx + 3.8, by + 3.9], [bx + 5.9, by + 1.6]], "f");
  P([[bx + 8, by + 2.7], [bx + 15.5, by + 2.7]], "f");
  const sy = by + 14, kx = m + cw * 0.46;
  P([[m, sy], [kx - 1.4, sy]], "d"); P(circ(kx, sy, 1.4, 16), "d"); P([[kx + 1.4, sy], [W - m, sy]], "f");
  const py = sy + 13;
  for (const p of pause(cx, py, 2.2)) P(p, "d");
  for (const p of skip(cx - 15, py, 1.8, -1)) P(p, "d");
  for (const p of skip(cx + 15, py, 1.8, 1)) P(p, "d");
  P([[cx - 13, H - 5.4], [cx + 13, H - 5.4]], "d");
  for (const [pts, kind] of phone) add(pts, kind);

  // The ring on the phone and the detail view, joined by a leader.
  const c: V2 = [bx + bw / 2, by + bh / 2], r = 12.5;
  add(circ(c[0], c[1], r, 64), "c");
  const D: V2 = [182, 74], R = 62, k = R / r;
  const big = circ(D[0], D[1], R, 128);
  add(big, "d");
  const dx = D[0] - c[0], dy = D[1] - c[1], dl = Math.hypot(dx, dy);
  add([[c[0] + (dx / dl) * r, c[1] + (dy / dl) * r], [D[0] - (dx / dl) * R, D[1] - (dy / dl) * R]], "f");
  // Inside: the same neighbourhood of the screen, enlarged, cut by the circle.
  const E = ([x, y]: V2): V2 => [D[0] + (x - c[0]) * k, D[1] + (y - c[1]) * k];
  for (const [pts, kind] of phone) {
    if (pts.length > 30 && kind === "o") continue;
    for (const run of clipIn(pts.map(E), big, 0.8)) add(run, kind === "f" ? "f" : "d");
  }
  // The enlarged badge carries what the small one cannot: the check and two readouts.
  const ex0 = E([bx, by])[0], ey0 = E([bx, by])[1], ew = bw * k, eh = bh * k;
  const seg = (u0: number, u1: number) => [ex0 + ew * u0, ex0 + ew * u1];
  const [a0, a1] = seg(0.4, 0.66), [b0, b1] = seg(0.72, 0.94);
  add([[a1 + 0.4 * ew * 0.03, ey0 + eh * 0.25], [a1 + 0.4 * ew * 0.03, ey0 + eh * 0.75]], "f");
  for (const [u0, u1] of [[a0, a1], [b0, b1]]) for (const t of [0.42, 0.62]) add([[u0 + 2, ey0 + eh * t], [u1 - 2, ey0 + eh * t]], "f");
  const lift = ey0 - 9;
  for (const [u0, u1, label] of [[a0, a1, "24"], [b0, b1, "96"]] as [number, number, string][]) {
    add([[u0, ey0 + 3], [u0, lift - 4]], "m"); add([[u1, ey0 + 3], [u1, lift - 4]], "m");
    add([[u0, lift], [u1, lift]], "m", { label, at: [(u0 + u1) / 2, lift, 0], off: [0, -11], ticks: true });
  }
  const callouts: Callout[] = [
    { from: [W, 128, 0], n: "phone", d: [16, 24] },
    { from: [ex0 + ew * 0.17, ey0 + eh * 0.78, 0], n: "check", d: [-12, 30] },
    { from: [D[0] + R * 0.71, D[1] + R * 0.71, 0], n: "detail", d: [14, 22] },
  ];
  return { lines, proj: flat, callouts };
}

// FIG. Read-along on the iPad: the narration turns the page; the right-hand page lifts
// from its lower corner, its back showing, the next page's lines under it.
export function figPageTurn(): Fig {
  const { lines, add, behind, dimX } = sheet();
  const W = 177.5, H = 249.7, bz = 7;
  const x0 = bz, y0 = bz, x1 = W - bz, y1 = H - bz;
  add(rrect(0, 0, W, H, 12, 8), "o");
  add(rrect(x0, y0, x1 - x0, y1 - y0, 5, 6), "d");
  add(circ(W / 2, 3.6, 0.9, 10), "d");
  // The fold, from the bottom edge up to the right edge, and the corner reflected over it.
  const A: V2 = [x1 - 84, y1], B: V2 = [x1, y1 - 118], C: V2 = [x1, y1];
  const ux = (B[0] - A[0]) / Math.hypot(B[0] - A[0], B[1] - A[1]), uy = (B[1] - A[1]) / Math.hypot(B[0] - A[0], B[1] - A[1]);
  let nx = -uy, ny = ux;
  if ((C[0] - A[0]) * nx + (C[1] - A[1]) * ny < 0) { nx = -nx; ny = -ny; }
  // A point on the corner's side of the fold, laid over onto the page, shortened as the
  // paper rolls up toward the viewer, and bent a little with the curl.
  const flip = ([x, y]: V2): V2 => {
    const s = (x - A[0]) * ux + (y - A[1]) * uy, d = (x - A[0]) * nx + (y - A[1]) * ny;
    const dd = 0.8 * d - 0.0016 * d * d, ss = s + 0.0022 * d * d;
    return [A[0] + ss * ux - dd * nx, A[1] + ss * uy - dd * ny];
  };
  const edge = (p: V2, q: V2, n = 30): V2[] => Array.from({ length: n + 1 }, (_, k) => [lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)] as V2);
  const flap = [...edge(A, C).map(flip), ...edge(C, B).map(flip).slice(1)];
  const corner: V2[] = [A, C, B, A];
  const flapPoly = [...flap, A];
  // Lines of type: this page outside the fold and the flap; the next page in the corner.
  const tx0 = x0 + 15, tx1 = x1 - 15, R = (i: number) => (i * 37) % 11;
  add([[W / 2 - 14, y0 + 10], [W / 2 + 14, y0 + 10]], "f");
  for (let i = 0; i < 27; i++) {
    const y = y0 + 22 + i * 7.6, end = R(i) === 3 ? tx0 + (tx1 - tx0) * 0.55 : tx1;
    if (y > y1 - 14) break;
    for (const run of clipOut([[tx0, y], [end, y]], [corner, flapPoly], 0.7)) add(run, "f");
    const ny2 = y + 3.8;
    if (ny2 < y1 - 14) for (const run of clipIn([[tx0, ny2], [tx1, ny2]], corner, 0.7)) for (const r2 of clipOut(run, [flapPoly], 0.7)) add(r2, "f");
  }
  // The flap: its edge, the roll along the fold, and the back of the page's own lines.
  add([A, ...flap.slice(1, -1), B], "o");
  add(edge([A[0] + nx * 4, A[1] + ny * 4], [B[0] + nx * 4, B[1] + ny * 4]).map(flip).filter((p) => inside(p, [...flapPoly])), "f");
  // The back of the page: its own lines, mirrored, every other one, kept off the edges.
  for (let i = 0; i < 27; i += 2) {
    const y = y0 + 22 + i * 7.6;
    if (y > y1 - 14) break;
    for (const run of clipIn([[tx0, y], [x1 - 9, y]], corner, 0.7)) {
      const m = run.map(flip).filter((p) => inside(p, flapPoly));
      if (m.length > 8) add(m.slice(3, -3), "f");
    }
  }
  add([A, B], "d");
  // The narration beside it: a speaker, the voice, and an arrow to the lifting corner.
  const vx = W + 28, vy = H - 176;
  add([[vx, vy - 4], [vx + 5, vy - 4], [vx + 12, vy - 10], [vx + 12, vy + 10], [vx + 5, vy + 4], [vx, vy + 4], [vx, vy - 4]], "o");
  const wave: V2[] = [];
  for (let x = 0; x <= 86; x += 0.4) {
    const e = Math.pow(Math.sin((Math.PI * x) / 86), 1.2) * (0.7 + 0.3 * Math.sin(x * 0.31));
    wave.push([vx + 20 + x, vy - e * 12 * Math.sin(x * 2.6) * (0.75 + 0.25 * Math.sin(x * 1.1))]);
  }
  add(wave, "d");
  const tip = flip([x1 - 6, y1 - 6]);
  const path = bezier([vx + 52, vy + 18], [vx + 50, vy + 96], [tip[0] + 60, tip[1] + 10], [tip[0] + 6, tip[1] + 2], 40);
  add(path, "d");
  const [ax, ay] = path[path.length - 2], [bx2, by2] = path[path.length - 1];
  for (const a of arrow([ax, ay], [bx2, by2], 4.5).slice(1)) add(a, "d");
  behind([]);
  dimX(0, W, H, H + 15, "177.5");
  const callouts: Callout[] = [
    { from: [x0 + 40, y0 + 52, 0], n: "page", d: [16, -26] },
    { from: [...flip([x1 - 20, y1 - 22]), 0] as V3, n: "flap", d: [14, 34] },
    { from: [vx + 64, vy - 9, 0], n: "voice", d: [14, -26] },
    { from: [vx + 6, vy + 6, 0], n: "speaker", d: [-14, 28] },
  ];
  return { lines, proj: flat, callouts };
}

// FIG. Bit-perfect on the desktop: the laptop sends the file's samples down the cable
// to the DAC unchanged, and the DAC drives the headphones on their stand.
export function figDac(): Fig {
  const { lines, add, behind } = sheet();
  const T = 0;
  // The laptop in side elevation, open, its front toward the DAC.
  const LD = 221, LT = 15.5;
  add(rrect(0, T - LT, LD, LT, 4, 4), "o");
  add([[LD - 10, T - LT + 4], [LD - 4, T - LT + 4]], "f");
  for (const fx of [16, LD - 22]) add(rrect(fx, T - 1.4, 10, 1.4, 0.6, 2), "d");
  const ang = (108 * Math.PI) / 180, h0: V2 = [5, T - LT + 1];
  const dir: V2 = [Math.cos(ang), -Math.sin(ang)], nrm: V2 = [-dir[1], dir[0]];
  const lid = (o: number, l: number): V2 => [h0[0] + dir[0] * l + nrm[0] * o, h0[1] + dir[1] * l + nrm[1] * o];
  const lm = lid(2.6, 0);
  add(rounded([lm, lid(0, 0), lid(0, LD), lid(5.2, LD), lid(5.2, 0), lm], 2.2), "o");
  add([lid(3.9, 8), lid(3.9, LD - 8)], "f");
  // The port, and the cable from it to the DAC.
  const port: V2 = [44, T - LT / 2];
  add(rrect(port[0] - 4.5, port[1] - 1.6, 9, 3.2, 1.6, 3), "d");
  add(rrect(port[0] - 6, port[1] - 3.2, 12, 6.4, 2, 3), "o");
  const D0 = 392, DW = 150, DH = 48;
  const usb = bezier([port[0] + 6, port[1]], [port[0] + 60, port[1] + 4], [D0 - 60, T - 3], [D0, T - 18], 40);
  add(usb.slice(0), "d");
  // The same samples at each end of the cable, and the sign between them.
  const v = (i: number) => 13 * Math.sin(i * 0.9 + 0.4) + 5 * Math.sin(i * 2.1);
  const group = (gx: number, gy: number) => {
    add([[gx - 4, gy], [gx + 7 * 5 + 4, gy]], "f");
    for (let i = 0; i < 6; i++) {
      const x = gx + i * 7, y = gy - v(i) * 1.3, dirn = Math.sign(gy - y) || 1;
      if (Math.abs(gy - y) > 1.5) add([[x, gy], [x, y + dirn * 1.5]], "d");
      add(circ(x, y, 1.5, 12), "d");
    }
  };
  const gy = T - 58;
  group(236, gy); group(D0 - 92, gy);
  const eq = (236 + 35 + D0 - 92) / 2;
  add([[eq - 6, gy - 3], [eq + 6, gy - 3]], "d"); add([[eq - 6, gy + 3], [eq + 6, gy + 3]], "d");
  // The DAC: faceplate, a row of lights, the headphone jack, the volume knob.
  const dac = rrect(D0, T - DH, DW, DH, 3.5, 4);
  add(dac, "o");
  add(rrect(D0 + 3, T - DH + 3, DW - 6, DH - 6, 2, 4), "f");
  for (const fx of [D0 + 10, D0 + DW - 22]) add(rrect(fx, T - 1.2, 12, 1.2, 0.5, 2), "d");
  const jack: V2 = [D0 + 22, T - 20];
  add(circ(jack[0], jack[1], 6.2, 32), "d"); add(circ(jack[0], jack[1], 6.35 / 2, 24), "d");
  for (let i = 0; i < 5; i++) add(circ(D0 + 44 + i * 9, T - 30, 1.3, 12), "d");
  add([[D0 + 42, T - 18], [D0 + 82, T - 18]], "f");
  const knob: V2 = [D0 + DW - 32, T - DH / 2];
  add(circ(knob[0], knob[1], 17, 64), "o"); add(circ(knob[0], knob[1], 13.5, 56), "d");
  add([[knob[0] + 4.5 * Math.cos(-2.2), knob[1] + 4.5 * Math.sin(-2.2)], [knob[0] + 11.5 * Math.cos(-2.2), knob[1] + 11.5 * Math.sin(-2.2)]], "d");
  for (let i = 0; i < 36; i++) { const a = (i / 36) * TAU; add([[knob[0] + 17 * Math.cos(a), knob[1] + 17 * Math.sin(a)], [knob[0] + 19 * Math.cos(a), knob[1] + 19 * Math.sin(a)]], "f"); }
  add([[jack[0] - 4.4, jack[1] + 4.4], [jack[0] - 12, T + 16]], "m", { label: "Ø 6.35", at: [jack[0] - 12, T + 16, 0], off: [-4, 9] });
  // The plug in the jack and its cable up to the near cup.
  const HX = 520, cupT = T - 196, cupB = T - 92, cupW = 34, CX = 84;
  add(rrect(jack[0] - 2.4, jack[1] + 4, 4.8, 9, 1.2, 2), "o");
  const lead = bezier([jack[0], jack[1] + 13], [jack[0] + 6, T + 10], [HX - CX - 40, T + 6], [HX - CX, cupB], 40);
  // The headphones on their stand, behind the DAC.
  behind([dac]);
  add(lead, "d");
  add(rrect(HX - 46, T - 9, 92, 9, 3, 3), "o");
  add([[HX - 4, T - 9], [HX - 4, T - 262]], "o"); add([[HX + 4, T - 9], [HX + 4, T - 262]], "o");
  add(rounded([[HX - 30, T - 255], [HX - 18, T - 268], [HX + 18, T - 268], [HX + 30, T - 255]], 8), "o");
  const bandC: V2 = [HX, cupT - 6];
  const bandArc = (rx: number, ry: number): V2[] => Array.from({ length: 65 }, (_, k) => { const a = Math.PI + (k / 64) * Math.PI; return [bandC[0] + rx * Math.cos(a), bandC[1] + ry * Math.sin(a)]; });
  add(bandArc(CX, 76), "o"); add(bandArc(CX - 7, 69), "o");
  for (const side of [-1, 1]) {
    const x = HX + side * CX;
    add([[x - 2.5, bandC[1]], [x - 2.5, cupT]], "d"); add([[x + 2.5, bandC[1]], [x + 2.5, cupT]], "d");
    add(rrect(x - cupW / 2, cupT, cupW, cupB - cupT, 14, 8), "o");
    const padX = side < 0 ? x + cupW / 2 - 9 : x - cupW / 2;
    add(rrect(padX, cupT + 7, 9, cupB - cupT - 14, 4.5, 6), "d");
  }
  behind([]);
  const callouts: Callout[] = [
    { from: [port[0], port[1] + 3.2, 0], n: "port", d: [-12, 30] },
    { from: [236 + 21, gy - 18, 0], n: "samples", d: [12, -26] },
    { from: [knob[0] + 12, knob[1] + 12, 0], n: "dac", d: [14, 26] },
    { from: [HX - CX - cupW / 2, cupT + 30, 0], n: "headphones", d: [-16, -22] },
  ];
  return { lines, proj: flat, callouts };
}

// FIG. The reader on the iPad in landscape: a two-page spread set as the book was
// printed: running heads and folios, a chapter ending on the left, the next opening
// on the right under its number and rule, with a drop cap.
export function figReader(): Fig {
  const { lines, add, dimX } = sheet();
  const W = 249.7, H = 177.5, bz = 7;
  const x0 = bz, y0 = bz, x1 = W - bz, y1 = H - bz, mid = W / 2;
  add(rrect(0, 0, W, H, 12, 8), "o");
  add(rrect(x0, y0, x1 - x0, y1 - y0, 5, 6), "d");
  add(circ(3.6, H / 2, 0.9, 10), "d");
  add([[mid, y0], [mid, y1]], "f");
  const LH = 6.4, R = (i: number) => (i * 29 + 7) % 13;
  const page = (px0: number, px1: number) => ({ a: px0, b: px1, c: (px0 + px1) / 2 });
  const L = page(x0 + 14, mid - 11), Rp = page(mid + 11, x1 - 14);
  // Running heads and folios.
  for (const p of [L, Rp]) {
    add([[p.c - 15, y0 + 9], [p.c + 15, y0 + 9]], "f");
    add([[p.c - 2.5, y1 - 7], [p.c + 2.5, y1 - 7]], "d");
  }
  // Left: the end of a chapter, and its closing ornament.
  let y = y0 + 19;
  for (let i = 0; i < 14; i++, y += LH) {
    const last = i === 13, indent = R(i) === 4 ? 5 : 0;
    add([[L.a + indent, y], [last ? lerp(L.a, L.b, 0.42) : L.b, y]], "f");
  }
  const oy = y + 8;
  add([[L.c - 3.2, oy], [L.c, oy - 2.6], [L.c + 3.2, oy], [L.c, oy + 2.6], [L.c - 3.2, oy]], "d");
  // Right: the chapter's number, a rule, its title, and the text under a drop cap.
  const ny = y0 + 26;
  for (const dx of [-2.6, 2.6]) add([[Rp.c + dx, ny - 6], [Rp.c + dx, ny + 6]], "o");
  add([[Rp.c - 5.6, ny - 6], [Rp.c + 5.6, ny - 6]], "o"); add([[Rp.c - 5.6, ny + 6], [Rp.c + 5.6, ny + 6]], "o");
  add([[Rp.c - 16, ny + 14], [Rp.c + 16, ny + 14]], "d");
  add([[Rp.c - 26, ny + 22], [Rp.c + 26, ny + 22]], "d");
  const ty = ny + 38, cap = 15;
  // The drop cap, three lines deep: a serifed T.
  const cx0 = Rp.a, cy0 = ty - 3.2, ch = LH * 2 + 6.4;
  add([[cx0, cy0 + 2.4], [cx0, cy0], [cx0 + cap - 2, cy0], [cx0 + cap - 2, cy0 + 2.4]], "o");
  add([[cx0 + (cap - 2) / 2, cy0], [cx0 + (cap - 2) / 2, cy0 + ch]], "o");
  add([[cx0 + (cap - 2) / 2 - 3, cy0 + ch], [cx0 + (cap - 2) / 2 + 3, cy0 + ch]], "o");
  y = ty;
  for (let i = 0; i < 15 && y < y1 - 14; i++, y += LH) {
    const start = i < 3 ? Rp.a + cap + 2 : Rp.a + (R(i) === 6 ? 5 : 0);
    add([[start, y], [R(i) === 9 ? lerp(Rp.a, Rp.b, 0.6) : Rp.b, y]], "f");
  }
  dimX(0, W, H, H + 15, "249.7");
  const callouts: Callout[] = [
    { from: [cx0 + 1, cy0 + 1.2, 0], n: "drop cap", d: [-16, -26] },
    { from: [Rp.c + 15, y0 + 9, 0], n: "running head", d: [14, -22] },
    { from: [L.c + 2.5, y1 - 7, 0], n: "folio", d: [12, 28] },
    { from: [Rp.c + 5.6, ny + 4, 0], n: "chapter number", d: [18, 16] },
  ];
  return { lines, proj: flat, callouts };
}
