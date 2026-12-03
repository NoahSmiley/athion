// What Athion makes, drawn as patent figures: Volumes playing on the phone, a book
// mid-turn, Prime's box and remote, and Flux's voice engine cleaning a voice.
// Hardware dimensions are the devices' own, in millimetres.
import { type Callout, type Fig, type Kind, type Line, type V2, type V3, TAU, arrow, axo, bezier, circ, clipOut, rng, rounded, rrect } from "./geom";

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// Figures laid out directly in screen units (mm, y down).
function sheet() {
  const lines: Line[] = [];
  const add = (pts: V2[], kind: Kind, extra: Partial<Line> = {}) => lines.push({ pts3: pts.map(([x, y]) => [x, y, 0] as V3), kind, ...extra });
  // Dimensions along x (at height y) or along y (at x), with extension lines from the part at `from`.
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
  return { lines, add, dimX, dimY };
}
const flat = (p: V3): V2 => [p[0], p[1]];

// A vertical prism (a footprint extruded from y0 to y1) in an axonometric view: the
// whole top rim, the part of the bottom rim that faces the viewer, and the silhouettes.
function prism(foot: V2[], y0: number, y1: number, P: (p: V3) => V2, th: number): { top: V2[]; bottom: V2[][]; sides: V2[][] } {
  const pts = foot.slice(0, -1), n = pts.length;
  const cx = pts.reduce((a, p) => a + p[0], 0) / n, cz = pts.reduce((a, p) => a + p[1], 0) / n;
  const st = Math.sin(th), ct = Math.cos(th);
  const faces = pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    let nx = -(b[1] - a[1]), nz = b[0] - a[0];
    if (nx * (p[0] - cx) + nz * (p[1] - cz) < 0) { nx = -nx; nz = -nz; }
    return -nx * st + nz * ct > 0;
  });
  const bottom: V2[][] = [], sides: V2[][] = [];
  let run: V2[] = [];
  const start = faces.findIndex((f, i) => !f && faces[(i + 1) % n]);
  for (let k = 1; k <= n; k++) {
    const i = (start + k) % n, p = pts[i];
    if (faces[i]) run.push(P([p[0], y0, p[1]]));
    if (faces[i] !== faces[(i + 1) % n]) {
      sides.push([P([p[0], y0, p[1]]), P([p[0], y1, p[1]])]);
      if (!faces[(i + 1) % n] && run.length) { bottom.push(run); run = []; }
    }
  }
  if (run.length) bottom.push(run);
  return { top: foot.map((p) => P([p[0], y1, p[1]])), bottom, sides };
}

// FIG. Volumes on the phone: front view with the player, and the left side.
export function figPhone(): Fig {
  const { lines, add, dimX, dimY } = sheet();
  const W = 71.9, H = 150, cx = W / 2;
  add(rrect(0, 0, W, H, 11.5, 8), "o");
  add(rrect(2.1, 2.1, W - 4.2, H - 4.2, 9.5, 8), "d");
  add(rrect(cx - 9.8, 5.6, 19.6, 5.8, 2.9, 4), "d");
  for (const [a, b] of [[29, 36], [42, 54], [58, 70]]) add([[0, a], [-0.8, a + 0.6], [-0.8, b - 0.6], [0, b]], "d");
  for (const [a, b] of [[46, 66], [93, 105]]) add([[W, a], [W + 0.8, a + 0.6], [W + 0.8, b - 0.6], [W, b]], "d");
  // The player: cover, title, scrubber, transport, volume.
  const m = 8.5, cw = W - 2 * m, ct = 22;
  add(rrect(m, ct, cw, cw, 2.4, 4), "d");
  for (const o of [7, 10.5, 14]) add([[m + 2, ct + o], [m + o, ct + 2]], "f");
  const ty = ct + cw + 8.5;
  add([[m, ty], [m + 34, ty]], "d"); add([[m, ty + 4.4], [m + 21, ty + 4.4]], "f");
  for (const k of [0, 1, 2]) add(circ(W - m - 0.6 - k * 2.4, ty + 2.2, 0.45, 8), "f");
  const sy = ty + 13.5, kx = m + cw * 0.38;
  add([[m, sy], [kx - 1.4, sy]], "d"); add(circ(kx, sy, 1.4, 16), "d"); add([[kx + 1.4, sy], [W - m, sy]], "f");
  add([[m, sy + 3.4], [m + 6, sy + 3.4]], "f"); add([[W - m - 7, sy + 3.4], [W - m, sy + 3.4]], "f");
  const py = sy + 16.5;
  add(rrect(cx - 3.7, py - 4.6, 2.5, 9.2, 0.6, 2), "d"); add(rrect(cx + 1.2, py - 4.6, 2.5, 9.2, 0.6, 2), "d");
  const tri = (x0: number, dir: number): V2[] => [[x0, py - 3.5], [x0 + dir * 5.2, py], [x0, py + 3.5], [x0, py - 3.5]];
  for (const [x, dir] of [[cx + 14, 1], [cx + 19.2, 1], [cx - 14, -1], [cx - 19.2, -1]]) add(tri(x, dir), "d");
  const vy = py + 14.5, v0 = m + 4.5, v1 = W - m - 5.5, vk = lerp(v0, v1, 0.62);
  add([[v0, vy], [vk, vy]], "d"); add([[vk, vy], [v1, vy]], "f");
  const spk = (x: number, s: number): V2[] => [[x, vy - s], [x + s, vy - s], [x + 2.2 * s, vy - 2 * s], [x + 2.2 * s, vy + 2 * s], [x + s, vy + s], [x, vy + s], [x, vy - s]];
  add(spk(m - 0.2, 0.75), "f"); add(spk(W - m - 3.4, 0.95), "f");
  add([[cx - 13, H - 5.4], [cx + 13, H - 5.4]], "d");
  // Left side: the screen faces the front view, the camera plateau the other way.
  const T = 8.75, sx = -24 - T;
  add(rrect(sx, 0, T, H, 3.4, 6), "o");
  add([[sx + T - 1.4, 4], [sx + T - 1.4, H - 4]], "f");
  add(rrect(sx + T / 2 - 1.6, 29, 3.2, 7, 1.6, 4), "d");
  add(rrect(sx + T / 2 - 1.7, 42, 3.4, 12, 1.7, 4), "d");
  add(rrect(sx + T / 2 - 1.7, 58, 3.4, 12, 1.7, 4), "d");
  add(rounded([[sx, 4.5], [sx - 3.2, 4.5], [sx - 3.2, 38], [sx, 38]], 1.5), "o");
  for (const [a, b] of [[8, 17], [21.5, 30.5]]) add(rounded([[sx - 3.2, a], [sx - 5, a], [sx - 5, b], [sx - 3.2, b]], 0.8), "d");
  dimX(0, W, H, H + 16, "71.9");
  dimY(0, H, sx - 2, sx - 18, "150.0");
  dimX(sx, sx + T, 0, -14, "8.75");
  const callouts: Callout[] = [
    { from: [W - m - 4, ct + 9, 0], n: "12" }, { from: [W - m - 3, sy, 0], n: "14" },
    { from: [cx + 24, py, 0], n: "16" }, { from: [W, 140, 0], n: "10" },
  ];
  return { lines, proj: flat, callouts };
}

// FIG. Volumes as a book: an open book with a page mid-turn, the turning page
// hiding what lies under it.
export function figBook(): Fig {
  const th = -0.42, P = axo(th, 0.86);
  const lines: Line[] = [];
  const out = (pts: V2[], kind: Kind, extra: Partial<Line> = {}) => lines.push({ pts3: pts.map(([x, y]) => [x, y, 0] as V3), kind, ...extra });
  const PW = 133, PD = 203, B = 3, EDGE = 13;
  const prof = bezier([0, 5.5], [3.5, 20], [28, 19.5], [PW, EDGE], 64);
  const yAt = (x: number) => {
    const ax = Math.abs(x);
    for (let i = 1; i < prof.length; i++) if (prof[i][0] >= ax) { const [x0, y0] = prof[i - 1], [x1, y1] = prof[i]; return y0 + ((y1 - y0) * (ax - x0)) / (x1 - x0 || 1); }
    return EDGE;
  };
  const surf = (xa: number, xb: number, z: number, lift = 0, n = 40): V2[] =>
    Array.from({ length: n + 1 }, (_, k) => { const x = lerp(xa, xb, k / n); return P([x, yAt(x) + lift, z]); });
  // The turning page: cross-sections from the foot (u = 0, nearest, furthest over) to the head.
  const L = PW - 3;
  const section = (u: number, n = 56): V3[] => {
    const z = -u * PD, a0 = lerp(1.2, 0.72, u), a1 = lerp(2.7, 1.62, u), pts: V3[] = [];
    let x = 0.6, y = 6;
    for (let k = 0; k <= n; k++) {
      pts.push([x, y, z]);
      const a = a0 + (a1 - a0) * Math.pow(k / n, 1.6);
      x += (Math.cos(a) * L) / n; y += (Math.sin(a) * L) / n;
    }
    return pts;
  };
  const near = section(0).map(P), far = section(1).map(P);
  const free: V2[] = Array.from({ length: 25 }, (_, k) => { const s = section(k / 24); return P(s[s.length - 1]); });
  const mask: V2[] = [...near, ...free, ...far.slice().reverse()];
  const hid = (pts: V2[], kind: Kind) => { for (const r of clipOut(pts, [mask], 0.8)) out(r, kind); };
  // The board under the book.
  const bx = PW + 3, bz = 3;
  out([P([-bx, 0, bz]), P([bx, 0, bz]), P([bx, B, bz]), P([-bx, B, bz]), P([-bx, 0, bz])], "o");
  out([P([bx, 0, bz]), P([bx, 0, -PD - bz]), P([bx, B, -PD - bz]), P([bx, B, bz])], "o");
  // The page block: front face, outer edges, far edge, gutter.
  out([P([-PW, EDGE, 0]), P([-PW, B, 0]), P([PW, B, 0]), P([PW, EDGE, 0])], "o");
  out(surf(-PW, 0, 0), "o"); out(surf(0, PW, 0), "o");
  out([P([-PW, EDGE, 0]), P([-PW, EDGE, -PD])], "o");
  out([P([PW, EDGE, 0]), P([PW, EDGE, -PD]), P([PW, B, -PD]), P([PW, B, 0])], "o");
  out(surf(-PW, 0, -PD), "o"); hid(surf(0, PW, -PD), "o");
  hid([P([0, 5.5, 0]), P([0, 5.5, -PD])], "d");
  // Leaves: on the front face and the fore-edge.
  for (const t of [0.2, 0.4, 0.6, 0.8]) {
    out(Array.from({ length: 81 }, (_, k) => { const x = lerp(-PW, PW, k / 80); return P([x, B + t * (yAt(x) - B), 0]); }), "f");
    out([P([PW, B + t * (EDGE - B), 0]), P([PW, B + t * (EDGE - B), -PD])], "f");
  }
  // Lines of type on both pages, with paragraph ends and indents.
  const R = rng(11);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 24; i++) {
      const z = -16 - i * 7.4, end = R() < 0.18 ? lerp(0.35, 0.8, R()) : 1, ind = R() < 0.14 ? 6 : 0;
      const a = side < 0 ? -PW + 13 + ind : 15 + ind, b = side < 0 ? lerp(a, -15, end) : lerp(a, PW - 13, end);
      const pts = surf(a, b, z, 0.05, 24);
      if (side < 0) out(pts, "f"); else hid(pts, "f");
    }
  }
  // The turning page itself, with its type following the curl.
  out(near, "o"); out(far, "o"); out(free, "o"); out([near[0], far[0]], "d");
  for (let i = 0; i < 24; i++) {
    const u = (16 + i * 7.4) / PD, s = section(u);
    const end = R() < 0.18 ? lerp(0.4, 0.8, R()) : 1, k0 = 6, k1 = Math.round(lerp(k0, s.length - 6, end));
    out(s.slice(k0, k1).map(P), "f");
  }
  // Dimensions: the page width across the front, the page height down the side.
  const dimA = (a: V3, b: V3, dir: V3, len: number, label: string, off: V2) => {
    const e = (p: V3, d: number): V3 => [p[0] + dir[0] * d, p[1] + dir[1] * d, p[2] + dir[2] * d];
    out([P(e(a, 4)), P(e(a, len + 6))], "m"); out([P(e(b, 4)), P(e(b, len + 6))], "m");
    out([P(e(a, len)), P(e(b, len))], "m", { label, at: [...P(e([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], len)), 0], off, ticks: true });
  };
  dimA([0, 0, bz], [PW, 0, bz], [0, -1, 0], 22, "133", [0, 14]);
  dimA([bx, 0, 0], [bx, 0, -PD], [1, 0, 0], 22, "203", [22, 6]);
  const mid = section(0.5);
  const callouts: Callout[] = [
    { from: [...P(mid[mid.length - 12]), 0], n: "20", d: [-40, -30] },
    { from: [...P([-70, yAt(70), -60]), 0], n: "22", d: [-44, -26] },
    { from: [...P([PW, 8, -150]), 0], n: "24" },
    { from: [...P([-90, 1.5, bz]), 0], n: "26", d: [-30, 30] },
  ];
  return { lines, proj: flat, callouts };
}

// FIG. Prime: the box and its remote on a table.
export function figTV(): Fig {
  const th = -0.55, P = axo(th, 0.66);
  const lines: Line[] = [];
  const out = (pts: V2[], kind: Kind, extra: Partial<Line> = {}) => lines.push({ pts3: pts.map(([x, y]) => [x, y, 0] as V3), kind, ...extra });
  const body = (foot: V2[], h: number) => {
    const p = prism(foot, 0, h, P, th);
    out(p.top, "o"); for (const b of p.bottom) out(b, "o"); for (const s of p.sides) out(s, "o");
  };
  // The box: 93 square, 31 high, with the top's glass inset from the rim and the status light in front.
  const S = 93, BH = 31;
  body(rrect(0, -S, S, S, 13, 10), BH);
  out(rrect(3.2, -S + 3.2, S - 6.4, S - 6.4, 10, 10).map(([x, z]) => P([x, BH, z])), "d");
  out(circ(0, 0, 0.9, 12).map(([a, b]) => { const q = P([S / 2, 13, 0]); return [q[0] + a * 1.4, q[1] + b * 0.8] as V2; }), "d");
  // The remote, lying turned a little, its face drawn in its own (u across, v down its length) frame.
  const RW = 35.4, RL = 136, RH = 9.25, al = -0.16, rcx = 150, rcz = -40;
  const W3 = (u: number, v: number, y = RH): V3 => {
    const du = u - RW / 2, dv = v - RL / 2;
    return [rcx + du * Math.cos(al) - dv * Math.sin(al), y, rcz + du * Math.sin(al) + dv * Math.cos(al)];
  };
  const face = (pts: V2[], kind: Kind) => out(pts.map(([u, v]) => P(W3(u, v))), kind);
  body(rrect(0, 0, RW, RL, 9, 10).map(([u, v]) => { const w = W3(u, v); return [w[0], w[2]] as V2; }), RH);
  const c = RW / 2;
  face(circ(c, 24.5, 14.2, 64), "d"); face(circ(c, 24.5, 6.3, 40), "d");
  face(circ(29.4, 6.2, 2.4, 20), "d");
  const L = 9.6, Rt = 25.8, r = 5.6;
  for (const [u, v] of [[L, 49], [Rt, 49], [L, 63.5], [L, 78]]) face(circ(u, v, r, 32), "d");
  face(rrect(Rt - r, 57.9, 2 * r, 25.7, r, 8), "d");
  face([[L + 0.9, 47.2], [L - 0.9, 49], [L + 0.9, 50.8]], "f");
  face([[Rt - 2.2, 47.4], [Rt + 2.2, 47.4], [Rt + 2.2, 50], [Rt - 2.2, 50], [Rt - 2.2, 47.4]], "f"); face([[Rt - 1, 51], [Rt + 1, 51]], "f");
  face([[L - 2.4, 62], [L - 0.4, 63.5], [L - 2.4, 65], [L - 2.4, 62]], "f"); face([[L + 0.8, 62], [L + 0.8, 65]], "f"); face([[L + 2, 62], [L + 2, 65]], "f");
  face([[L - 1.8, 77.2], [L - 0.8, 77.2], [L + 0.4, 76.2], [L + 0.4, 79.8], [L - 0.8, 78.8], [L - 1.8, 78.8], [L - 1.8, 77.2]], "f");
  face([[Rt - 1.4, 63], [Rt + 1.4, 63]], "f"); face([[Rt, 61.6], [Rt, 64.4]], "f"); face([[Rt - 1.4, 78.4], [Rt + 1.4, 78.4]], "f");
  out([P(W3(RW, 30, 6)), P(W3(RW, 41, 6))], "d"); out([P(W3(RW, 30, 3.4)), P(W3(RW, 41, 3.4))], "d");
  // Dimensions: the box across its front, the remote along its length.
  const ext = (a: V3, b: V3) => out([P(a), P(b)], "m");
  ext([-10, 0, 0], [-36, 0, 0]); ext([-10, 0, -S], [-36, 0, -S]);
  out([P([-30, 0, 0]), P([-30, 0, -S])], "m", { label: "93", at: [...P([-30, 0, -S / 2]), 0], off: [-16, 10], ticks: true });
  ext(W3(RW - 6, 0, 0), W3(RW + 26, 0, 0)); ext(W3(RW - 6, RL, 0), W3(RW + 26, RL, 0));
  out([P(W3(RW + 20, 0, 0)), P(W3(RW + 20, RL, 0))], "m", { label: "136", at: [...P(W3(RW + 20, RL / 2, 0)), 0], off: [22, 0], ticks: true });
  const callouts: Callout[] = [
    { from: [...P([10, BH, -60]), 0], n: "30", d: [-36, -34] },
    { from: [...P(W3(4, 110)), 0], n: "32", d: [-44, 24] },
    { from: [...P(W3(c + 9, 18)), 0], n: "34", up: true },
    { from: [...P([S / 2, 13, 0]), 0], n: "36", d: [-30, 40] },
  ];
  return { lines, proj: flat, callouts };
}

// FIG. Flux: a voice taken in with the room's noise, through the network, out clean.
export function figVoice(): Fig {
  const { lines, add } = sheet();
  const R = rng(7), X1 = 240, yN = 0, yC = 236;
  const bursts: [number, number, number][] = [[16, 74, 1], [94, 148, 0.8], [166, 228, 0.95]];
  const env = (x: number) => {
    let e = 0;
    for (const [a, b, h] of bursts) if (x > a && x < b) { const t = (x - a) / (b - a); e = Math.max(e, h * Math.pow(Math.sin(Math.PI * t), 1.3) * (0.78 + 0.22 * Math.sin(t * 19))); }
    return e;
  };
  const voice = (x: number) => env(x) * 25 * (0.72 * Math.sin((x * TAU) / 2.25) + 0.28 * Math.sin((x * TAU) / 1.12 + 1.3));
  const noisy: V2[] = [], clean: V2[] = [];
  for (let x = 0; x <= X1; x += 0.45) {
    noisy.push([x, yN - voice(x) - (R() - 0.5) * 10 - Math.sin(x * 0.7) * 1.4]);
    clean.push([x, yC - voice(x)]);
  }
  add(circ(-21, yN, 7, 40), "o"); add([[-14, yN - 7], [-14, yN + 7]], "o"); add([[-14, yN], [-3, yN]], "d");
  add(noisy, "d");
  for (const a of arrow([120, 40], [120, 70], 5)) add(a, "d");
  add(rrect(48, 74, 144, 82, 5, 6), "o");
  const layers = [[70, 3], [102, 5], [138, 5], [170, 3]] as const, cy = 115, gap = 13, nr = 3.3;
  const nodes = layers.map(([x, k]) => Array.from({ length: k }, (_, i) => [x, cy + (i - (k - 1) / 2) * gap] as V2));
  for (let l = 0; l < nodes.length - 1; l++) for (const a of nodes[l]) for (const b of nodes[l + 1]) {
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy);
    add([[a[0] + (dx * nr) / d, a[1] + (dy * nr) / d], [b[0] - (dx * nr) / d, b[1] - (dy * nr) / d]], "f");
  }
  for (const layer of nodes) for (const [x, y] of layer) add(circ(x, y, nr, 20), "d");
  for (const a of arrow([120, 158], [120, 194], 5)) add(a, "d");
  add(clean, "d");
  add([[X1, yC], [248, yC]], "d");
  add([[248, yC - 3.5], [253, yC - 3.5], [253, yC + 3.5], [248, yC + 3.5], [248, yC - 3.5]], "o");
  add([[253, yC - 3.5], [261, yC - 10], [261, yC + 10], [253, yC + 3.5]], "o");
  // A ruler of 10 ms frames under the clean voice, and one 100 ms span dimensioned.
  const ry = yC + 34;
  add([[0, ry], [X1, ry]], "f");
  for (let x = 0; x <= X1; x += 4) add([[x, ry], [x, ry + (x % 40 === 0 ? 4.5 : 2)]], "f");
  add([[0, ry + 7], [0, ry + 15]], "m"); add([[40, ry + 7], [40, ry + 15]], "m");
  add([[0, ry + 12], [40, ry + 12]], "m", { label: "100 ms", at: [20, ry + 12, 0], off: [0, 13], ticks: true });
  const callouts: Callout[] = [
    { from: [-24, yN + 6, 0], n: "40", d: [-14, 46] }, { from: [62, yN + 16, 0], n: "42", d: [-30, 44] },
    { from: [192, 100, 0], n: "44" }, { from: [210, yC + 12, 0], n: "46", d: [40, 22] },
  ];
  return { lines, proj: flat, callouts };
}
