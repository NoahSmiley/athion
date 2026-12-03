// Volumes, figure by figure: the three devices it runs on holding the same place in
// a book, the bit-for-bit check behind the quality badge, the radio archive, and a
// book read along with its narrator. Device dimensions are Apple's, in millimetres.
import { type Callout, type Fig, type Kind, type Line, type V2, type V3, TAU, arc, arrow, circ, clipOut, rng, rounded, rrect } from "./geom";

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
  return { lines, add, behind, dimX };
}

// Rounded rectangle with its own top and bottom radii (a laptop lid: round on top, tight at the hinge).
function rr2(x: number, y: number, w: number, h: number, rt: number, rb: number): V2[] {
  const p: V2[] = [];
  const corner = (cx: number, cy: number, r: number, a0: number) => { for (let k = 0; k <= 6; k++) { const a = (a0 + (k / 6) * 0.25) * TAU; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
  corner(x + w - rt, y + rt, rt, -0.25); corner(x + w - rb, y + h - rb, rb, 0); corner(x + rb, y + h - rb, rb, 0.25); corner(x + rt, y + rt, rt, 0.5);
  p.push(p[0]);
  return p;
}

// Player glyphs, centred on (cx, cy) with size s: pause bars and skip triangles.
function pause(cx: number, cy: number, s: number): V2[][] {
  return [rrect(cx - 1.5 * s, cy - 1.8 * s, 1 * s, 3.6 * s, 0.25 * s, 2), rrect(cx + 0.5 * s, cy - 1.8 * s, 1 * s, 3.6 * s, 0.25 * s, 2)];
}
function skip(cx: number, cy: number, s: number, dir: 1 | -1): V2[][] {
  const t = (x0: number): V2[] => [[x0, cy - 1.4 * s], [x0 + dir * 2 * s, cy], [x0, cy + 1.4 * s], [x0, cy - 1.4 * s]];
  return [t(cx - dir * 2 * s), t(cx)];
}
// The 15-second skip of the book player: an open ring with an arrowhead.
function jump(cx: number, cy: number, r: number, dir: 1 | -1): V2[][] {
  const a0 = dir > 0 ? -0.62 * Math.PI : -0.38 * Math.PI, a1 = dir > 0 ? 1.2 * Math.PI : -2.2 * Math.PI;
  const ring = arc(cx, cy, r, a0, a1, 28);
  const [ex, ey] = ring[0], h = r * 0.55;
  return [ring, [[ex - dir * h, ey - h * 0.7], [ex, ey], [ex - dir * h * 0.2, ey + h * 0.9]]];
}

// FIG. Volumes on a MacBook Pro 14, an iPad Pro 11 and an iPhone 17 Pro, each paused at
// the same place in the same book: the three scrubbers' knobs sit on one line.
export function figDevices(): Fig {
  const { lines, add, behind, dimX } = sheet();
  const T = 260, Y = T - 31, K = 0.38; // table line, the scrubbers' common height, how far into the book
  // MacBook Pro 14: lid and base, front elevation.
  const LW = 312.6, BH = 13, LB = T - BH, LH = 212, LT = LB - LH;
  const sx0 = 6, sx1 = LW - 6, sTop = LT + 6, sBot = LB - 12;
  const lid = rr2(0, LT, LW, LH, 10, 2), base = rrect(0, LB, LW, BH, 2.5, 3);
  // iPad Pro 11, portrait, standing behind the laptop's right edge.
  const IW = 177.5, IH = 249.7, ix = 292, iTop = T - IH;
  const ipad = rrect(ix, iTop, IW, IH, 13, 8);
  // iPhone 17 Pro in front of the iPad.
  const PW = 71.9, PH = 150, px = ix + IW - 40, pTop = T - PH;
  const phone = rrect(px, pTop, PW, PH, 11.5, 8);

  // The iPhone, in front of everything.
  add(phone, "o");
  add(rrect(px + 2.1, pTop + 2.1, PW - 4.2, PH - 4.2, 9.5, 8), "d");
  add(rrect(px + PW / 2 - 9.8, pTop + 5.6, 19.6, 5.8, 2.9, 4), "d");
  add([[px + PW, pTop + 46], [px + PW + 0.8, pTop + 46.6], [px + PW + 0.8, pTop + 65.4], [px + PW, pTop + 66]], "d");
  {
    const m = 7.5, cw = PW - 2 * m, ct = T - 112;
    add([[px + PW / 2 - 5, pTop + 18], [px + PW / 2 + 5, pTop + 18]], "f");
    add(rrect(px + m, ct, cw, cw, 2.2, 4), "d");
    for (const o of [6, 9.5, 13]) add([[px + m + 2, ct + o], [px + m + o, ct + 2]], "f");
    const ty = ct + cw + 8;
    add([[px + m, ty], [px + m + 32, ty]], "d"); add([[px + m, ty + 4.4], [px + m + 20, ty + 4.4]], "f");
    const k = lerp(px + m, px + PW - m, K);
    add([[px + m, Y], [k - 1.3, Y]], "d"); add(circ(k, Y, 1.3, 16), "d"); add([[k + 1.3, Y], [px + PW - m, Y]], "f");
    add(circ(k, Y, 4.2, 24), "f");
    for (const g of pause(px + PW / 2, T - 18, 1.6)) add(g, "d");
    for (const g of skip(px + PW / 2 + 15, T - 18, 1.6, 1)) add(g, "d");
    for (const g of skip(px + PW / 2 - 15, T - 18, 1.6, -1)) add(g, "d");
    add([[px + PW / 2 - 12, T - 5.4], [px + PW / 2 + 12, T - 5.4]], "d");
  }

  // The MacBook, in front of the iPad.
  behind([phone]);
  add(lid, "o"); add(base, "o");
  add(rrect(sx0, sTop, sx1 - sx0, sBot - sTop, 4, 4), "d");
  add(rounded([[LW / 2 - 15, sTop], [LW / 2 - 15, sTop + 5.5], [LW / 2 + 15, sTop + 5.5], [LW / 2 + 15, sTop]], 1.6), "d");
  add([[LW / 2 - 11, LB], [LW / 2 - 7, LB + 2.4], [LW / 2 + 7, LB + 2.4], [LW / 2 + 11, LB]], "d");
  for (const fx of [22, LW - 38]) add([[fx, T], [fx, T + 1], [fx + 16, T + 1], [fx + 16, T]], "d");
  {
    // The desktop app: sidebar, a shelf of covers, and the player bar along the bottom.
    const side = sx0 + 64, top = sTop + 9;
    add([[side, top], [side, Y - 9]], "f");
    for (let i = 0; i < 7; i++) add([[sx0 + 9, top + 10 + i * 9], [sx0 + 9 + [40, 30, 36, 26, 38, 22, 32][i], top + 10 + i * 9]], "f");
    add([[side + 12, top + 10], [side + 70, top + 10]], "d");
    for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) {
      const x = side + 12 + c * 45, y = top + 20 + r * 58;
      add(rrect(x, y, 37, 37, 1.6, 3), "d");
      add([[x, y + 43], [x + [30, 22, 26, 33, 20][(c + r * 2) % 5], y + 43]], "f");
    }
    add([[sx0, Y - 9], [sx1, Y - 9]], "f");
    add(rrect(sx0 + 8, Y - 5.5, 11, 11, 1, 2), "d");
    add([[sx0 + 23, Y - 2.4], [sx0 + 58, Y - 2.4]], "d"); add([[sx0 + 23, Y + 2.4], [sx0 + 46, Y + 2.4]], "f");
    for (const g of pause(sx0 + 84, Y, 1.25)) add(g, "d");
    for (const g of skip(sx0 + 96, Y, 1.25, 1)) add(g, "d");
    for (const g of skip(sx0 + 72, Y, 1.25, -1)) add(g, "d");
    const a = sx0 + 108, b = sx0 + 236, k = lerp(a, b, K);
    add([[a, Y], [k - 1.2, Y]], "d"); add(circ(k, Y, 1.2, 16), "d"); add([[k + 1.2, Y], [b, Y]], "f");
    add(circ(k, Y, 4.2, 24), "f");
    add([[sx0 + 252, Y], [sx1 - 9, Y]], "f");
  }

  // The iPad, behind both.
  behind([phone, lid, base]);
  add(ipad, "o");
  add(rrect(ix + 6.4, iTop + 6.4, IW - 12.8, IH - 12.8, 7.6, 6), "d");
  add(circ(ix + IW - 3.2, iTop + IH / 2, 0.9, 10), "d");
  {
    const cw = 110, cx = ix + IW / 2, ct = iTop + 22;
    add(rrect(cx - cw / 2, ct, cw, cw, 2.6, 4), "d");
    for (const o of [9, 14, 19]) add([[cx - cw / 2 + 2.5, ct + o], [cx - cw / 2 + o, ct + 2.5]], "f");
    const l0 = cx - cw / 2, ty = ct + cw + 11;
    add([[l0, ty], [l0 + 62, ty]], "d"); add([[l0, ty + 5], [l0 + 40, ty + 5]], "f");
    for (let i = 0; i < 4; i++) add([[l0, ty + 15 + i * 6.5], [l0 + [108, 104, 110, 66][i], ty + 15 + i * 6.5]], "f");
    const k = lerp(l0, l0 + cw, K);
    add([[l0, Y], [k - 1.5, Y]], "d"); add(circ(k, Y, 1.5, 16), "d"); add([[k + 1.5, Y], [l0 + cw, Y]], "f");
    add(circ(k, Y, 4.2, 24), "f");
    for (const g of pause(cx, T - 17, 1.8)) add(g, "d");
    for (const g of jump(cx - 20, T - 17, 3.6, -1)) add(g, "d");
    for (const g of jump(cx + 20, T - 17, 3.6, 1)) add(g, "d");
    add([[cx - 16, T - 9.5], [cx + 16, T - 9.5]], "d");
  }

  // The same place in the book: the three ringed knobs lie on one line, which runs on
  // past the devices at either side.
  behind([]);
  add([[-16, Y], [0, Y]], "c"); add([[px + PW, Y], [px + PW + 16, Y]], "c");

  dimX(0, LW, T + 1, T + 18, "312.6");
  dimX(px, px + PW, T, T + 18, "71.9");
  dimX(ix, ix + IW, iTop, iTop - 16, "177.5");
  const callouts: Callout[] = [
    { from: [LW * 0.22, LT, 0], n: "laptop", d: [-16, -30] },
    { from: [ix + IW, iTop + 40, 0], n: "tablet", d: [18, -12] },
    { from: [px + PW, T - 80, 0], n: "phone", d: [18, 22] },
    { from: [-16, Y, 0], n: "place", d: [-14, 28] },
  ];
  return { lines, proj: flat, callouts };
}

// FIG. The quality badge's proof: the samples in the file on the server and the
// samples the phone decoded, stem by stem, equal at every one.
export function figSignal(): Fig {
  const { lines, add } = sheet();
  const N = 24, step = 10, A = 0, B = 124, MID = (A + B) / 2;
  const v = (i: number) => 25 * Math.sin(i * 0.55 + 0.3) + 8 * Math.sin(i * 1.31 + 0.6) - 3 * Math.cos(i * 2.1);
  for (const base of [A, B]) {
    add([[-4, base], [N * step - step + 4, base]], "f");
    for (let i = 0; i < N; i++) {
      const x = i * step, y = base - v(i), r = 1.5, dir = Math.sign(base - y) || 1;
      if (Math.abs(base - y) > r) add([[x, base], [x, y + dir * r]], "d");
      add(circ(x, y, r, 12), "d");
    }
  }
  // Compared sample by sample.
  for (let i = 0; i < N; i++) { const x = i * step; add([[x - 2, MID - 1.4], [x + 2, MID - 1.4]], "f"); add([[x - 2, MID + 1.4], [x + 2, MID + 1.4]], "f"); }
  // The server sends the file as it is; the phone decodes it.
  const sx = -96;
  for (const y of [-18, -2]) {
    add(rrect(sx, y, 58, 14, 1.5, 3), "o");
    for (let k = 0; k < 4; k++) add(rrect(sx + 5 + k * 9, y + 4, 7, 6, 0.8, 2), "f");
    add(circ(sx + 51, y + 7, 1, 10), "d");
  }
  for (const a of arrow([sx + 62, -4], [-12, -4], 4)) add(a, "d");
  const phx = sx + 18, phy = B - 26;
  add(rrect(phx, phy, 23, 47, 4.6, 5), "o"); add(rrect(phx + 1.2, phy + 1.2, 20.6, 44.6, 3.6, 5), "d");
  add(rrect(phx + 8, phy + 2.6, 7, 2.2, 1.1, 3), "d");
  for (const a of arrow([phx + 27, B], [-12, B], 4)) add(a, "d");
  for (const a of arrow([phx + 11.5, 16], [phx + 11.5, phy - 4], 4)) add(a, "d");
  // Equal everywhere: the badge.
  const bx = N * step + 20;
  for (const a of arrow([N * step - step + 10, MID], [bx - 4, MID], 4)) add(a, "d");
  add(rrect(bx, MID - 10, 44, 20, 10, 8), "o");
  add([[bx + 11, MID + 0.5], [bx + 16.5, MID + 5.5], [bx + 30, MID - 6]], "d");
  const callouts: Callout[] = [
    { from: [sx + 40, -18, 0], n: "server", d: [12, -24] },
    { from: [N * step - step + 4, A, 0], n: "file", d: [16, -26] },
    { from: [phx, B + 6, 0], n: "phone", d: [-14, 26] },
    { from: [bx + 22, MID + 10, 0], n: "badge", d: [14, 30] },
  ];
  return { lines, proj: flat, callouts };
}

// FIG. The radio archive: a tabletop radio, and under it the archive as a ruler of
// nights, one tick for every ten, with the night now playing marked.
export function figRadio(): Fig {
  const { lines, add, dimX } = sheet();
  const W = 230, H = 134;
  add(rounded([[0, H], [0, 0], [W, 0], [W, H]], 22), "o");
  add([[0, H], [W, H]], "o");
  add(rounded([[5, H - 5], [5, 5], [W - 5, 5], [W - 5, H - 5]], 18), "f");
  add([[5, H - 5], [W - 5, H - 5]], "f");
  for (const fx of [24, W - 44]) add(rounded([[fx, H], [fx + 2, H + 5], [fx + 18, H + 5], [fx + 20, H]], 1.5), "d");
  // Speaker grille: concentric rings behind a round opening.
  const gx = 68, gy = H / 2;
  add(circ(gx, gy, 47, 96), "o");
  for (const r of [41, 34.5, 28, 21.5, 15, 8.5]) add(circ(gx, gy, r, 80), "f");
  add(circ(gx, gy, 2.2, 14), "d");
  // Tuning dial: a window with its scale and needle.
  const dx0 = 132, dx1 = 214, dy0 = 26, dy1 = 62;
  add(rrect(dx0, dy0, dx1 - dx0, dy1 - dy0, 4, 4), "o");
  const marks = [60, 70, 80, 100, 120, 140, 160], named = [60, 100, 160], f0 = Math.log(53), f1 = Math.log(166);
  const fx = (f: number) => lerp(dx0 + 6, dx1 - 6, (Math.log(f) - f0) / (f1 - f0));
  for (let f = 54; f <= 160; f += 2) { const x = fx(f), big = marks.includes(f); add([[x, dy1 - 5], [x, dy1 - (big ? 11 : 8)]], "f"); }
  add([[dx0 + 4, dy1 - 5], [dx1 - 4, dy1 - 5]], "f");
  for (const f of named) add([[fx(f), dy0 + 9], [fx(f), dy0 + 9.01]], "m", { label: String(f), at: [fx(f), dy0 + 11, 0], off: [0, 0], small: true });
  const nx = fx(96);
  add([[nx, dy0 + 3], [nx, dy1 - 3]], "d");
  // Knobs: volume and tuning.
  for (const kx of [150, 196]) {
    add(circ(kx, 96, 11, 48), "o"); add(circ(kx, 96, 8, 40), "d");
    add([[kx, 89.5], [kx, 93]], "d");
  }
  // The archive: 1,615 nights, a tick for every ten, taller every fifty and every hundred.
  const R0 = -56, R1 = W + 56, ry = H + 34, n = 1615;
  const at = (night: number) => lerp(R0, R1, night / n);
  add([[R0, ry], [R1, ry]], "d");
  for (let k = 0; k <= n; k += 10) add([[at(k), ry], [at(k), ry + (k % 100 === 0 ? 7 : k % 50 === 0 ? 4.5 : 2.4)]], "f");
  add([[R1, ry], [R1, ry + 7]], "f");
  const now = at(1162);
  add([[now, ry - 1.5], [now - 3, ry - 6.5], [now + 3, ry - 6.5], [now, ry - 1.5]], "d");
  dimX(R0, R1, ry + 7, ry + 22, "1,615");
  const callouts: Callout[] = [
    { from: [gx - 40, gy - 24, 0], n: "grille", d: [-16, -26] },
    { from: [dx1, dy0 + 10, 0], n: "dial", d: [16, -20] },
    { from: [now - 3, ry - 5, 0], n: "night", d: [-36, -18] },
    { from: [R1, ry + 3, 0], n: "archive", d: [14, 24] },
  ];
  return { lines, proj: flat, callouts };
}

// FIG. Read-along: a spread of the book, broken off below, the line being read boxed
// with the word being spoken underlined, and the narration of that line beneath it,
// each word directly above its stretch of the waveform.
export function figReadAlong(): Fig {
  const { lines, add } = sheet();
  const R = rng(23), PW = 128, G = 6, top = 0, LH = 7.2, x0 = 13, x1 = PW - 11;
  const pages = [0, PW + G];
  const bottom = 109;
  // Spread outline, broken off at the bottom with a break line.
  const brk = (a: number, b: number): V2[] => {
    const pts: V2[] = [];
    for (let k = 0; k <= 16; k++) { const t = k / 16; pts.push([lerp(a, b, t), bottom + (k % 2 ? 2.2 : -2.2) * (k > 0 && k < 16 ? 1 : 0)]); }
    return pts;
  };
  for (const p of pages) {
    add([[p, bottom], [p, top], [p + PW, top], [p + PW, bottom]], "o");
    add(brk(p, p + PW), "o");
    add([[p + PW / 2 - 14, top + 7], [p + PW / 2 + 14, top + 7]], "f");
  }
  // Lines of type as runs of words; one sentence (two lines on the right-hand page) is read.
  const SL = 11; // the line being read: the last one above the break on the right-hand page
  const said: { a: number; b: number; y: number }[] = [];

  for (const [pi, p] of pages.entries()) {
    for (let l = 0; l < 12; l++) {
      const y = top + 17 + l * LH;
      if (y > bottom - 5) break;
      const last = (pi === 0 && l === 4) || (pi === 1 && l === 3);
      let x = p + x0 + (l === 0 && pi === 1 ? 5 : 0);
      const end = p + (last ? x1 - 46 : x1);
      while (x < end - 4) {
        const len = Math.min(end - x, 4 + R() * 12);
        const inSentence = pi === 1 && l === SL;
        if (inSentence) said.push({ a: x, b: x + len, y });
        add([[x, y], [x + len, y]], inSentence ? "d" : "f");
        x += len + 2.6;
      }
    }
  }
  // The line boxed; further down, the word being said underlined.
  const byLine = new Map<number, { a: number; b: number }>();
  for (const s of said) { const r = byLine.get(s.y); byLine.set(s.y, r ? { a: Math.min(r.a, s.a), b: Math.max(r.b, s.b) } : { a: s.a, b: s.b }); }
  for (const [y, r] of byLine) add(rrect(r.a - 2, y - 3, r.b - r.a + 4, 6, 1.6, 3), "d");
  // The narration of that line: each word's stretch of the waveform directly beneath it.
  const spoken = Math.min(4, said.length - 2);
  const wy = bottom + 33, voice = rng(5), wa = said[0].a, wb = said[said.length - 1].b;
  add([[wa - 6, wy], [wb + 6, wy]], "f");
  for (const [i, w] of said.entries()) {
    const pts: V2[] = [];
    for (let t = w.a; t <= w.b; t += 0.34) {
      const u = (t - w.a) / (w.b - w.a), env = Math.pow(Math.sin(Math.PI * u), 0.8) * (0.55 + 0.45 * voice());
      pts.push([t, wy - env * 11 * Math.sin(t * 3.3) * (i === spoken ? 1.2 : 0.9)]);
    }
    add(pts, i === spoken ? "d" : "f");
    if (i > 0) add([[w.a - 1.3, wy - 2.5], [w.a - 1.3, wy + 2.5]], "f");
    const c = (w.a + w.b) / 2;
    add([[c, w.y + 3.6], [c, wy - 15]], "f");
  }
  const cur = said[spoken];
  add([[cur.a, cur.y + 1.6], [cur.b, cur.y + 1.6]], "o");
  const ph = (cur.a + cur.b) / 2;
  add([[ph, wy - 18], [ph, wy + 18]], "d");
  add([[ph - 2.4, wy + 18], [ph + 2.4, wy + 18]], "d");
  const first = said[0];
  const callouts: Callout[] = [
    { from: [PW * 0.12, top + 17 + 2 * LH, 0], n: "page", d: [-16, -30] },
    { from: [first.a - 2, first.y + 2, 0], n: "sentence", d: [-40, 34] },
    { from: [wa - 6, wy, 0], n: "narration", d: [-40, 14] },
    { from: [ph, wy + 18, 0], n: "playhead", d: [-40, 16] },
  ];
  return { lines, proj: flat, callouts };
}

