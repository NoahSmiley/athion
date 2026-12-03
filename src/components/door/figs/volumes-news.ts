// Volumes, for the homepage's stories and rail: the late-night radio archive, every
// account's own listening, the desktop apps on Mac and Windows, Spotify playlists
// beside the home library, and one shelf for audiobooks, books and radio.
import { type Callout, type Fig, type Kind, type Line, type V2, type V3, TAU, arc, arrow, axo, bezier, circ, clipOut, inside, rng, rounded, rrect } from "./geom";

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
  return { lines, add, behind };
}

// Rounded rectangle with its own top and bottom radii (a laptop lid: round on top, tight at the hinge).
function rr2(x: number, y: number, w: number, h: number, rt: number, rb: number): V2[] {
  const p: V2[] = [];
  const corner = (cx: number, cy: number, r: number, a0: number) => { for (let k = 0; k <= 6; k++) { const a = (a0 + (k / 6) * 0.25) * TAU; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
  corner(x + w - rt, y + rt, rt, -0.25); corner(x + w - rb, y + h - rb, rb, 0); corner(x + rb, y + h - rb, rb, 0.25); corner(x + rt, y + rt, rt, 0.5);
  p.push(p[0]);
  return p;
}

// Player glyphs, centred on (cx, cy) with size s.
function pause(cx: number, cy: number, s: number): V2[][] {
  return [rrect(cx - 1.5 * s, cy - 1.8 * s, 1 * s, 3.6 * s, 0.25 * s, 2), rrect(cx + 0.5 * s, cy - 1.8 * s, 1 * s, 3.6 * s, 0.25 * s, 2)];
}
function skip(cx: number, cy: number, s: number, dir: 1 | -1): V2[][] {
  const t = (x0: number): V2[] => [[x0, cy - 1.4 * s], [x0 + dir * 2 * s, cy], [x0, cy + 1.4 * s], [x0, cy - 1.4 * s]];
  return [t(cx - dir * 2 * s), t(cx)];
}

// A small padlock centred on (cx, cy): body and shackle.
function padlock(cx: number, cy: number, s: number): V2[][] {
  const w = 8 * s, h = 6.4 * s, top = cy - h / 2 + 1.5 * s;
  return [
    rrect(cx - w / 2, top, w, h, 1 * s, 2),
    [[cx - 2.6 * s, top], [cx - 2.6 * s, top - 1.6 * s], ...arc(cx, top - 1.6 * s, 2.6 * s, Math.PI, TAU, 12).slice(1), [cx + 2.6 * s, top]],
  ];
}

// The Volumes desktop app inside a screen: sidebar, a grid of covers, the player bar.
function deskApp(add: (p: V2[], k: Kind) => void, x: number, y: number, w: number, h: number, cols: number) {
  const side = x + w * 0.2, bar = y + h - h * 0.14;
  add([[side, y + 3], [side, bar]], "f");
  add([[x, bar], [x + w, bar]], "f");
  const items = [0.62, 0.48, 0.56, 0.4, 0.52];
  items.forEach((f, i) => add([[x + 4, y + 7 + i * (h * 0.075)], [x + 4 + (side - x - 8) * f, y + 7 + i * (h * 0.075)]], "f"));
  add(rrect(x + 2.5, y + 7 + 1 * (h * 0.075) - 2.6, side - x - 5, 5.2, 1.4, 2), "f");
  const gx = side + 6, gw = x + w - 6 - gx, gap = gw * 0.05, cw = (gw - gap * (cols - 1)) / cols;
  add([[gx, y + 7], [gx + gw * 0.32, y + 7]], "d");
  for (let r = 0; r < 2; r++) for (let c = 0; c < cols; c++) {
    const cx = gx + c * (cw + gap), cy = y + 14 + r * (cw + 9);
    if (cy + cw + 5 > bar - 2) continue;
    add(rrect(cx, cy, cw, cw, 1, 2), "d");
    add([[cx, cy + cw + 3.2], [cx + cw * 0.7, cy + cw + 3.2]], "f");
  }
  const by = (bar + y + h) / 2, bh = (y + h - bar) * 0.62;
  add(rrect(x + 4, by - bh / 2, bh, bh, 0.8, 2), "d");
  add([[x + 6 + bh, by - 1.2], [x + 6 + bh + w * 0.1, by - 1.2]], "f");
  const mid = x + w * 0.5, s = Math.max(0.55, bh * 0.16);
  for (const g of pause(mid, by, s)) add(g, "d");
  for (const g of skip(mid + 8 * s, by, s, 1)) add(g, "d");
  for (const g of skip(mid - 8 * s, by, s, -1)) add(g, "d");
  const sx0 = mid + 16 * s, sx1 = x + w - 6, k = lerp(sx0, sx1, 0.35);
  add([[sx0, by], [k, by]], "d"); add([[k, by], [sx1, by]], "f"); add(circ(k, by, Math.max(0.6, s * 0.8), 12), "d");
}

// FIG. The late-night radio archive: a broadcast microphone on its desk stand and a
// reel of tape beside it.
export function figArchive(): Fig {
  const { lines, add, behind } = sheet();
  // The microphone body: round shoulders, tapering to a rounded foot; x = 0 is its axis.
  const hw = (y: number) => (y < 31 ? Math.sqrt(Math.max(0, 31 * 31 - (31 - y) ** 2)) : y < 70 ? lerp(31, 24, (y - 31) / 39) : Math.sqrt(Math.max(0, 24 * 24 - (y - 70) ** 2)));
  const body: V2[] = [...arc(0, 31, 31, Math.PI, TAU, 40), [24, 70], ...arc(0, 70, 24, 0, Math.PI, 32), [-31, 31]];
  // The yoke: a U-shaped band from the two pivots round under the body.
  const U = (r: number): V2[] => [[-r, 50], ...arc(0, 82, r, Math.PI, 0, 36), [r, 50]];
  const stem: V2[] = rect4(-5, 117, 10, 34);
  // Front to back: knobs, body, yoke, stem, base.
  const knobs = [circ(-37, 50, 5.2, 24), circ(37, 50, 5.2, 24)];
  for (const k of knobs) add(k, "o");
  for (const s of [-1, 1]) add(circ(37 * s, 50, 2, 12), "d");
  behind(knobs);
  add(body, "o");
  // Slots across the grille, a band at the waist.
  for (let y = 9; y < 90; y += 5.6) {
    if (Math.abs(y - 50) < 5) continue;
    const w = hw(y) - 5.5;
    if (w < 6) continue;
    add(rrect(-w, y - 1.2, 2 * w, 2.4, 1.2, 2), "d");
  }
  add([[-hw(46.5), 46.5], [hw(46.5), 46.5]], "d"); add([[-hw(53.5), 53.5], [hw(53.5), 53.5]], "d");
  behind([...knobs, body]);
  add(U(39), "o"); add(U(35), "o");
  behind([...knobs, body, U(39)]);
  add(stem, "o");
  add([[-5, 124], [5, 124]], "d"); add([[-5, 127], [5, 127]], "d");
  behind([stem]);
  add(bezier([-50, 165], [-40, 145], [40, 145], [50, 165], 40), "o");
  add(rrect(-56, 165, 112, 7, 2.5, 3), "o");
  add(bezier([-44, 161], [-34, 147.5], [34, 147.5], [44, 161], 36), "f");
  behind([]);
  // The cable leaves the base to the left.
  add(bezier([-56, 169], [-78, 170], [-92, 178], [-118, 176], 24), "d");
  add(bezier([-56, 171.5], [-78, 172.5], [-92, 180.5], [-118, 178.5], 24), "d");

  // The reel, face on: flange, three windows onto the tape pack, the hub.
  const cx = 160, cy = 88, R = 78;
  add(circ(cx, cy, R, 120), "o");
  add(circ(cx, cy, R - 3.5, 120), "f");
  const windows: V2[][] = [];
  for (const a of [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6]) {
    const h = 0.56, r0 = 30, r1 = 64;
    const outer = arc(cx, cy, r1, a - h, a + h, 18), inner = arc(cx, cy, r0, a + h * 0.82, a - h * 0.82, 12);
    const mid: V2 = [cx + r1 * Math.cos(a), cy + r1 * Math.sin(a)];
    const half = outer.slice(9);
    const shape = rounded([mid, ...half.slice(1), ...inner, ...outer.slice(0, 10)], 7);
    windows.push(shape);
    add(shape, "d");
    // The tape pack seen through the window: its edge and a few wraps.
    for (const [rt, k] of [[52, "d"], [47, "f"], [42, "f"], [37, "f"]] as const) {
      const span = arc(cx, cy, rt, a - h * 0.86, a + h * 0.86, 20).filter((p) => inside(p, shape));
      if (span.length > 1) add(span, k);
    }
  }
  add(circ(cx, cy, 22, 60), "d");
  add(circ(cx, cy, 15, 48), "f");
  const hub: V2[] = [];
  for (let k = 0; k < 3; k++) {
    const a0 = (k / 3) * TAU - Math.PI / 2, n = 10;
    for (let j = 0; j <= n; j++) { const a = a0 + 0.42 + (j / n) * (TAU / 3 - 0.84); hub.push([cx + 7 * Math.cos(a), cy + 7 * Math.sin(a)]); }
    const b = a0 + TAU / 3 - 0.42, c = a0 + TAU / 3 + 0.42, m = a0 + TAU / 3;
    hub.push([cx + 7 * Math.cos(b), cy + 7 * Math.sin(b)], [cx + 10.5 * Math.cos(m - 0.22), cy + 10.5 * Math.sin(m - 0.22)], [cx + 10.5 * Math.cos(m + 0.22), cy + 10.5 * Math.sin(m + 0.22)], [cx + 7 * Math.cos(c), cy + 7 * Math.sin(c)]);
  }
  hub.push(hub[0]);
  add(hub, "d");
  // Tape runs tangent to the pack at the bottom, out to the right beyond the flange.
  const tA: V2 = [cx, cy + 52], tB: V2 = [cx, cy + 55];
  const run = (p: V2): V2[] => { const out: V2[] = []; for (let x = 0; x <= 120; x += 2) { const q: V2 = [p[0] + x, p[1] + (x > 90 ? (x - 90) ** 2 * 0.012 : 0)]; if (Math.hypot(q[0] - cx, q[1] - cy) > R + 0.4) out.push(q); } return out; };
  add(run(tA), "d"); add(run(tB), "d");
  const callouts: Callout[] = [
    { from: [-hw(24) + 1, 24, 0], n: "grille", d: [-14, 30] },
    { from: [42, 50, 0], n: "yoke pivot", d: [14, 34] },
    { from: [52, 170, 0], n: "base", d: [16, 22] },
    { from: [cx + R * Math.cos(-0.6), cy + R * Math.sin(-0.6), 0], n: "reel", d: [16, 28] },
  ];
  return { lines, proj: flat, callouts };
}
function rect4(x: number, y: number, w: number, h: number): V2[] { return [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]; }

// FIG. Every account keeps its own listening: one server, three listeners, each
// history inside its own locked boundary, nothing passing between them.
export function figAccounts(): Fig {
  const { lines, add } = sheet();
  const PW = 46, PH = 94, xs = [-100, 0, 100], M = 10;
  xs.forEach((c, i) => {
    const x = c - PW / 2;
    add(rrect(x, 0, PW, PH, 7.5, 6), "o");
    add(rrect(x + 2, 2, PW - 4, PH - 4, 5.8, 6), "d");
    add(rrect(c - 6.5, 4.4, 13, 3.8, 1.9, 3), "d");
    // Each history: a heading, then rows of covers and titles of its own lengths.
    const R = rng(31 + i * 17);
    add([[x + 6, 15], [x + 6 + 12 + R() * 10, 15]], "d");
    for (let r = 0; r < 6; r++) {
      const ry = 22 + r * 10.6;
      add(rrect(x + 6, ry, 6.4, 6.4, 0.8, 2), "d");
      add([[x + 15.5, ry + 1.8], [x + 15.5 + 8 + R() * 16, ry + 1.8]], "d");
      add([[x + 15.5, ry + 4.8], [x + 15.5 + 5 + R() * 10, ry + 4.8]], "f");
    }
    add([[c - 9, PH - 4.6], [c + 9, PH - 4.6]], "d");
    // Its boundary, and the lock on it.
    const bx = c - PW / 2 - M, bw = PW + 2 * M;
    add(rrect(bx, -M, bw, PH + 2 * M, 6, 6), "c");
    for (const g of padlock(bx + bw, -M, 1)) add(g, "o");
  });
  // The server, in front elevation.
  const SW = 190, SY = 172, SH = 34, sx = -SW / 2;
  add(rrect(sx, SY, SW, SH, 2, 3), "o");
  add([[sx + 9, SY + 4], [sx + 9, SY + SH - 4]], "d"); add([[sx + SW - 9, SY + 4], [sx + SW - 9, SY + SH - 4]], "d");
  for (let k = 0; k < 4; k++) add(rrect(sx + 18 + k * 26, SY + 8, 22, 18, 1.2, 2), "d");
  for (let k = 0; k < 4; k++) add([[sx + 22 + k * 26, SY + 17], [sx + 36 + k * 26, SY + 17]], "f");
  for (let k = 0; k < 9; k++) add([[sx + 126 + k * 5, SY + 9], [sx + 126 + k * 5, SY + 25]], "f");
  add(circ(sx + SW - 18, SY + 12, 1.4, 12), "d");
  // A separate line to each listener; none of them meet.
  const feeds: [number, number][] = [[-50, -100], [0, 0], [50, 100]];
  for (const [from, to] of feeds) {
    const pts: V2[] = from === to ? [[from, SY], [to, PH + M + 1]] : rounded([[from, SY], [from, 146], [to, 146], [to, PH + M + 1]], 8);
    add(pts, "d");
    const end = pts[pts.length - 1];
    add([[end[0] - 2, end[1] + 3.6], end, [end[0] + 2, end[1] + 3.6]], "d");
  }
  const callouts: Callout[] = [
    { from: [sx + SW - 6, SY + SH, 0], n: "server", d: [16, 22] },
    { from: [100 + 12, PH, 0], n: "listener", d: [12, 26] },
    { from: [-100 + PW / 2 + M, 88, 0], n: "boundary", d: [12, 24] },
    { from: [PW / 2 + M + 3.5, -M + 2, 0], n: "lock", d: [12, 26] },
  ];
  return { lines, proj: flat, callouts };
}

// FIG. Volumes on the desktop: a laptop, and a monitor with its own tower, both
// showing the desktop app.
export function figDesktops(): Fig {
  const { lines, add, behind } = sheet();
  // Laptop (y = 0 is the desk).
  const LW = 214, lidX = 7, lidW = 200, lidH = 136, lidB = -11;
  add(rr2(lidX, lidB - lidH, lidW, lidH, 8, 2), "o");
  add(rrect(lidX + 6, lidB - lidH + 6, lidW - 12, lidH - 14, 3, 3), "d");
  add(circ(lidX + lidW / 2, lidB - lidH + 3, 0.8, 8), "f");
  deskApp(add, lidX + 9, lidB - lidH + 9, lidW - 18, lidH - 20, 4);
  add(rrect(0, -9, LW, 9, 2, 3), "o");
  add([[LW / 2 - 13, -9], [LW / 2 - 9, -6.6], [LW / 2 + 9, -6.6], [LW / 2 + 13, -9]], "d");
  // Monitor on its stand.
  const MX = 250, MW = 300, MT = -236, MH = 176, MB = MT + MH;
  const panel = rrect(MX, MT, MW, MH, 4, 4);
  add(panel, "o");
  add(rrect(MX + 6, MT + 6, MW - 12, MH - 18, 2, 3), "d");
  deskApp(add, MX + 9, MT + 9, MW - 18, MH - 24, 5);
  add([[MX + MW / 2 - 8, MB - 6], [MX + MW / 2 + 8, MB - 6]], "f");
  behind([panel]);
  const neck = rrect(MX + MW / 2 - 14, MB - 4, 28, -MB - 6, 3, 3);
  add(neck, "o");
  behind([panel, neck]);
  add(rrect(MX + MW / 2 - 62, -10, 124, 10, 3, 3), "o");
  add([[MX + MW / 2 - 56, -4], [MX + MW / 2 + 56, -4]], "f");
  behind([]);
  // The tower: front panel with power, ports and an intake.
  const TX = 584, TW = 92, TT = -224;
  add(rrect(TX, TT, TW, -TT - 4, 3, 3), "o");
  add([[TX + 6, TT + 6], [TX + TW - 6, TT + 6], [TX + TW - 6, -10], [TX + 6, -10], [TX + 6, TT + 6]], "f");
  add(circ(TX + TW / 2, TT + 18, 5, 24), "d"); add(circ(TX + TW / 2, TT + 18, 2.2, 12), "d");
  for (const k of [-1, 1]) add(rrect(TX + TW / 2 + k * 12 - 4, TT + 32, 8, 3, 0.6, 2), "d");
  add(circ(TX + TW / 2, TT + 33.5, 1.6, 10), "d");
  for (let y = TT + 50; y < -22; y += 6.5) add([[TX + 16, y], [TX + TW - 16, y]], "f");
  for (const fx of [TX + 8, TX + TW - 22]) add(rrect(fx, -4, 14, 4, 1, 2), "d");
  // The desk.
  add([[-14, 0], [TX + TW + 16, 0]], "f");
  const callouts: Callout[] = [
    { from: [14, -4, 0], n: "laptop", d: [-12, 30] },
    { from: [MX + 22, MB - 13, 0], n: "player bar", d: [-8, 44] },
    { from: [TX + 10, -4, 0], n: "tower", d: [-10, 34] },
  ];
  return { lines, proj: flat, callouts };
}

// A cloud made of three overlapping round lobes and a flat bottom, centred on (cx, cy).
function cloud(cx: number, cy: number, s: number): V2[] {
  const lobes: [number, number, number][] = [[cx - 9 * s, cy + 2 * s, 6.5 * s], [cx + 1 * s, cy - 2.5 * s, 9 * s], [cx + 11 * s, cy + 2.5 * s, 6 * s]];
  const base = cy + 7.5 * s, pts: [number, V2][] = [];
  for (const [x, y, r] of lobes) for (let k = 0; k < 120; k++) {
    const a = (k / 120) * TAU, p: V2 = [x + r * Math.cos(a), y + r * Math.sin(a)];
    if (p[1] > base) continue;
    if (lobes.some(([x2, y2, r2]) => (x2 !== x || y2 !== y) && Math.hypot(p[0] - x2, p[1] - y2) < r2 - 0.01)) continue;
    if (p[0] > cx - 9 * s && p[0] < cx + 11 * s && p[1] > cy + 2 * s) continue;
    pts.push([Math.atan2(p[1] - base, p[0] - cx), p]);
  }
  pts.sort((a, b) => a[0] - b[0]);
  const out = pts.map((p) => p[1]);
  return [[cx - 15.5 * s, base], ...out, [cx + 17 * s, base], [cx - 15.5 * s, base]];
}

// FIG. Spotify playlists next to the home library: a streamed playlist and a crate of
// records, both arriving in one list on the phone.
export function figSpotify(): Fig {
  const { lines, add, behind } = sheet();
  // The streamed playlist: a cloud, its stream, the list.
  const LX = -205, LW = 112, LT = -52, LH = 124;
  add(cloud(LX + LW / 2, -86, 1), "o");
  add([[LX + LW / 2, -76], [LX + LW / 2, LT - 3]], "c");
  add([[LX + LW / 2 - 2.4, LT - 6.6], [LX + LW / 2, LT - 3], [LX + LW / 2 + 2.4, LT - 6.6]], "d");
  add(rrect(LX, LT, LW, LH, 5, 4), "o");
  add([[LX + 8, LT + 10], [LX + 48, LT + 10]], "d");
  const R = rng(5);
  for (let r = 0; r < 6; r++) {
    const y = LT + 22 + r * 16.5;
    add(rrect(LX + 8, y, 10, 10, 1, 2), "d");
    add([[LX + 24, y + 3], [LX + 24 + 30 + R() * 34, y + 3]], "d");
    add([[LX + 24, y + 7.4], [LX + 24 + 16 + R() * 20, y + 7.4]], "f");
  }
  // The phone in the middle, holding both in one list.
  const PW = 64, PH = 132, px = -PW / 2, pt = -PH / 2;
  add(rrect(px, pt, PW, PH, 10, 6), "o");
  add(rrect(px + 2.6, pt + 2.6, PW - 5.2, PH - 5.2, 8, 6), "d");
  add(rrect(-8.5, pt + 5.4, 17, 4.6, 2.3, 3), "d");
  add([[px + 8, pt + 19], [px + 30, pt + 19]], "d");
  for (let r = 0; r < 8; r++) {
    const y = pt + 27 + r * 11.6;
    add(rrect(px + 8, y, 7.4, 7.4, 0.9, 2), "d");
    add([[px + 19, y + 2.2], [px + 19 + 12 + R() * 14, y + 2.2]], "d");
    add([[px + 19, y + 5.4], [px + 19 + 8 + R() * 8, y + 5.4]], "f");
    // Where each one came from: a little cloud, or a record.
    if (r % 2 === 0) add(cloud(px + PW - 10.5, y + 3.2, 0.24), "f");
    else { add(circ(px + PW - 10.5, y + 3.7, 2.8, 16), "f"); add(circ(px + PW - 10.5, y + 3.7, 0.7, 8), "f"); }
  }
  add([[-10, PH / 2 - 5], [10, PH / 2 - 5]], "d");
  // The crate of records, in a light axonometric view, to the right.
  const P0 = axo(-0.55, 0.5), O: V2 = [118, 50];
  const P = (x: number, y: number, z: number): V2 => { const [a, b] = P0([x, y, z]); return [O[0] + a, O[1] + b]; };
  const CW = 136, CD = 150, CH = 58;
  const front = [P(0, 0, 0), P(CW, 0, 0), P(CW, CH, 0), P(0, CH, 0), P(0, 0, 0)];
  const side = [P(CW, 0, 0), P(CW, 0, -CD), P(CW, CH, -CD), P(CW, CH, 0), P(CW, 0, 0)];
  add(front, "o"); add(side, "o");
  // Hand slot in the front, slats on the side.
  const slot = [P(CW / 2 - 22, CH - 14, 0), P(CW / 2 + 22, CH - 14, 0), P(CW / 2 + 22, CH - 22, 0), P(CW / 2 - 22, CH - 22, 0)];
  add(rounded([...slot, slot[0], slot[1]], 3.5).slice(1), "d");
  add([P(CW, CH * 0.5, 0), P(CW, CH * 0.5, -CD)], "f");
  // Sleeves, front to back, each hiding what is behind it; one record half drawn out.
  const masks: V2[][] = [front, side];
  const RS = rng(9);
  for (let i = 0; i < 13; i++) {
    const z = -8 - i * 10.8, h = CH + 18 + RS() * 10, x0 = 4, x1 = CW - 4;
    const sleeve = [P(x0, 4, z), P(x1, 4, z), P(x1, h, z), P(x0, h, z), P(x0, 4, z)];
    behind([...masks]);
    add([P(x0, h, z), P(x1, h, z)], "o");
    add([P(x0, CH, z), P(x0, h, z)], "d"); add([P(x1, CH, z), P(x1, h, z)], "d");
    if (i === 4) {
      const disc: V2[] = [];
      // The disc rides up out of its sleeve: only what clears the sleeve's mouth shows.
      const dc = h + 4, dr = 58, up = (a: number) => Math.sin(a) > -4 / dr;
      const ring = (r: number, n: number): V2[] => Array.from({ length: n + 1 }, (_, k) => { const a = -Math.PI / 2 + (k / n) * TAU; return [a, 0] as V2; }).map(([a]) => a).filter(up).map((a) => P(CW / 2 + r * Math.cos(a), dc + r * Math.sin(a), z + 1));
      const top = ring(dr, 120);
      add(top, "o");
      add(ring(dr - 3, 120), "f");
      add(ring(18, 60).filter((p) => !inside(p, sleeve)), "d");
      add(ring(1.6, 16), "d");
      masks.push([...top, top[0]]);
    }
    masks.push(sleeve);
  }
  behind([...masks.slice(2)]);
  add([P(0, CH, 0), P(0, CH, -CD), P(CW, CH, -CD)], "o");
  behind([]);
  // Both sources into the one list.
  for (const a of arrow([LX + LW + 4, 10], [px - 6, 10], 4.5)) add(a, "d");
  const cl = front[3];
  for (const a of arrow([cl[0] - 6, 10], [PW / 2 + 6, 10], 4.5)) add(a, "d");
  const callouts: Callout[] = [
    { from: [LX + LW - 14, LT + LH, 0], n: "streamed playlist", d: [14, 26] },
    { from: [px + PW - 2.6, pt + 40, 0], n: "combined list", d: [16, -30] },
    { from: [px + PW - 10.5, pt + 27 + 11.6 + 3.7 + 2.8, 0], n: "source mark", d: [14, 34] },
    { from: [front[1][0] - 8, front[1][1], 0], n: "crate", d: [16, 24] },
  ];
  return { lines, proj: flat, callouts };
}

// FIG. One shelf for all of it: books, audiobook boxes and a boxed set of radio shows,
// between bookends, one book leaning.
export function figShelf(): Fig {
  const { lines, add, behind } = sheet();
  type Item = { kind: "book" | "audio" | "set"; w: number; h: number };
  const items: Item[] = [
    { kind: "book", w: 22, h: 158 }, { kind: "book", w: 16, h: 141 }, { kind: "book", w: 30, h: 166 },
    { kind: "audio", w: 38, h: 132 }, { kind: "audio", w: 34, h: 132 }, { kind: "book", w: 19, h: 150 },
    { kind: "set", w: 70, h: 118 }, { kind: "book", w: 25, h: 146 }, { kind: "book", w: 14, h: 128 },
  ];
  const masks: V2[][] = [];
  const spineBook = (x: number, w: number, h: number, seed: number) => {
    const R = rng(seed);
    add(rrect(x, -h, w, h, 1.2, 2), "o");
    for (const y of [-h + 9, -h + 12, -12, -9]) add([[x + 1.5, y], [x + w - 1.5, y]], "f");
    const t0 = -h + 26 + R() * 10, t1 = t0 + 34 + R() * 20;
    add(rrect(x + 3, t0, w - 6, t1 - t0, 0.8, 2), "d");
    for (let k = 0; k < 3; k++) { const y = t0 + 7 + k * 6; if (y < t1 - 3) add([[x + 5, y], [x + w - 5 - R() * (w - 12) * 0.4, y]], "f"); }
    add([[x + w / 2 - 2.5, -22], [x + w / 2 + 2.5, -22]], "f");
  };
  const headphones = (cx: number, cy: number, s: number) => {
    add(arc(cx, cy, 5 * s, Math.PI, TAU, 16), "d");
    add(rrect(cx - 6 * s, cy - 0.5 * s, 2.6 * s, 5 * s, 0.9 * s, 2), "d");
    add(rrect(cx + 3.4 * s, cy - 0.5 * s, 2.6 * s, 5 * s, 0.9 * s, 2), "d");
  };
  const waves = (cx: number, cy: number, s: number) => {
    add(circ(cx, cy, 0.9 * s, 8), "d");
    for (const r of [3, 5.4]) { add(arc(cx, cy, r * s, -0.75, 0.75, 10), "d"); add(arc(cx, cy, r * s, Math.PI - 0.75, Math.PI + 0.75, 10), "d"); }
  };
  // Left bookend.
  const BH = 112;
  add(rrect(0, -BH, 3.5, BH, 1, 2), "o");
  let x = 7;
  const flangeL = [[3.5, -2.2], [40, -2.2]] as V2[];
  items.forEach((it, i) => {
    if (it.kind === "book") spineBook(x, it.w, it.h, 40 + i * 7);
    else if (it.kind === "audio") {
      add(rrect(x, -it.h, it.w, it.h, 2, 3), "o");
      add(rrect(x + 3, -it.h + 3, it.w - 6, it.h - 6, 1.4, 3), "f");
      headphones(x + it.w / 2, -it.h + 22, 1.3);
      add([[x + 8, -it.h + 40], [x + it.w - 8, -it.h + 40]], "d"); add([[x + 10, -it.h + 46], [x + it.w - 12, -it.h + 46]], "f");
      add([[x + 8, -26], [x + it.w - 8, -26]], "f");
    } else {
      // The boxed set: slipcase frame, four spines inside, each with the radio mark.
      add(rrect(x, -it.h, it.w, it.h, 1.5, 3), "o");
      add([[x + 3, -it.h + 3], [x + it.w - 3, -it.h + 3], [x + it.w - 3, -3], [x + 3, -3], [x + 3, -it.h + 3]], "d");
      const sw = (it.w - 6) / 4;
      for (let k = 1; k < 4; k++) add([[x + 3 + k * sw, -it.h + 3], [x + 3 + k * sw, -3]], "d");
      for (let k = 0; k < 4; k++) {
        const cx = x + 3 + (k + 0.5) * sw;
        waves(cx, -it.h + 20, 0.95);
        add([[cx - sw / 2 + 3, -it.h + 34], [cx + sw / 2 - 3, -it.h + 34]], "f");
        add([[cx - 1.5, -16], [cx + 1.5, -16]], "f");
      }
    }
    masks.push(rrect(x, -it.h, it.w, it.h, 1.2, 2));
    x += it.w + 1.2;
  });
  // The leaning book, its foot against the last upright, its top on the right bookend.
  const th = 0.28, lw = 21, lh = 152, xr = x + 2 + lw * Math.cos(th), plateX = xr + BH * Math.tan(th);
  const rot = ([u, v]: V2): V2 => [xr + u * Math.cos(th) - v * Math.sin(th), u * Math.sin(th) + v * Math.cos(th)];
  const lean = rrect(-lw, -lh, lw, lh, 1.2, 2).map(rot);
  add(lean, "o");
  for (const v of [-lh + 9, -lh + 12, -12, -9]) add([rot([-lw + 1.5, v]), rot([-1.5, v])], "f");
  add(rrect(-lw + 3, -lh + 32, lw - 6, 48, 0.8, 2).map(rot), "d");
  for (let k = 0; k < 3; k++) add([rot([-lw + 5, -lh + 40 + k * 6]), rot([-5 - k * 2, -lh + 40 + k * 6])], "f");
  // Right bookend, behind the leaning book.
  behind([lean]);
  add(rrect(plateX, -BH, 3.5, BH, 1, 2), "o");
  add([[plateX, -2.2], [plateX - 38, -2.2]], "d");
  behind(masks);
  add(flangeL, "d");
  behind([]);
  const end = plateX + 3.5;
  // The shelf and its brackets.
  add(rrect(-12, 0, end + 24, 11, 1.5, 3), "o");
  add([[-10, 3.2], [end + 10, 3.2]], "f");
  for (const bx of [24, end - 28]) { add(rrect(bx, 11, 5, 34, 1, 2), "d"); add(circ(bx + 2.5, 30, 1.2, 10), "f"); }
  const audio = items.slice(0, 3).reduce((a, it) => a + it.w + 1.2, 7);
  const set = items.slice(0, 6).reduce((a, it) => a + it.w + 1.2, 7);
  const callouts: Callout[] = [
    { from: [audio + 19, -10, 0], n: "audiobook box", d: [-10, 46] },
    { from: [set + 50, -10, 0], n: "boxed radio set", d: [-10, 46] },
    { from: [...rot([-lw / 2, -10]), 0], n: "leaning book", d: [-10, 46] },
    { from: [plateX + 2, -3, 0], n: "bookend", d: [6, 46] },
  ];
  return { lines, proj: flat, callouts };
}
