// More Prime figures, each made for one place on the site: the living room the
// library plays in (the Prime page's hero), the remote beside a fan of films (the
// home page card), and a film playing in a laptop's browser (the page's Web card).
// The remote carries its real dimensions (mm); the room is drawn to scale in cm.
import { type Callout, type Fig, type Kind, type Line, type V2, type V3, arc, axo, bezier, circ, clipOut, inside, rect, rng, rounded, rrect } from "./geom";

function sheet() {
  const lines: Line[] = [];
  const add = (pts: V2[], kind: Kind, extra: Partial<Line> = {}) => lines.push({ pts3: pts.map(([x, y]) => [x, y, 0] as V3), kind, ...extra });
  return { lines, add };
}
const flat = (p: V3): V2 => [p[0], p[1]];

// Keep only the parts of a polyline that fall inside a closed outline.
function clipIn(pts: V2[], poly: V2[], step = 0.4): V2[][] {
  const runs: V2[][] = [];
  let cur: V2[] = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const [ax, ay] = pts[k], [bx, by] = pts[k + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let j = 0; j <= n; j++) {
      if (j === n && k < pts.length - 2) continue;
      const p: V2 = [ax + ((bx - ax) * j) / n, ay + ((by - ay) * j) / n];
      if (inside(p, poly)) cur.push(p);
      else { if (cur.length > 1) runs.push(cur); cur = []; }
    }
  }
  if (cur.length > 1) runs.push(cur);
  return runs;
}

// A hidden line: short dashes along a straight run.
function dashes(a: V2, b: V2, on = 3, off = 2.4): V2[][] {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, out: V2[][] = [];
  for (let s = 0; s < l; s += on + off) { const e = Math.min(l, s + on); out.push([[a[0] + ux * s, a[1] + uy * s], [a[0] + ux * e, a[1] + uy * e]]); }
  return out;
}

// FIG. The living room: the television on the wall showing Prime's home screen,
// the box on the console beneath it, and the sofa it is watched from. Elevation, cm.
export function figLivingRoom(): Fig {
  const { lines, add } = sheet();
  const FLOOR = 250;
  // Floor, with section hatching below it, and the skirting where nothing stands in front.
  add([[-12, FLOOR], [432, FLOOR]], "o");
  for (let x = -8; x < 430; x += 9) add([[x, FLOOR + 1], [x - 5, FLOOR + 6]], "f");
  add([[-12, 243], [312, 243]], "f"); add([[410, 243], [432, 243]], "f");
  // The television, hung on the wall.
  const tx = 97.5, ty = 70, tw = 145, th = 83;
  add(rrect(tx, ty, tw, th, 1.2, 3), "o");
  const sx = 99, sy = 71.5, sw = 142, sh = 80, screen = rect(sx, sy, sw, sh);
  add(screen, "d");
  // Prime's home screen: the bar, a banner with a skyline at dusk, rows of posters.
  add([[sx + 5, sy + 5], [sx + 12, sy + 5]], "d");
  for (const [a, b] of [[20, 28], [32, 40], [44, 50]]) add([[sx + a, sy + 5], [sx + b, sy + 5]], "f");
  add(circ(sx + sw - 6, sy + 5, 1.6, 14), "f");
  const bx = sx + 5, by = sy + 9, bw = sw - 10, bh = 30;
  add(rrect(bx, by, bw, bh, 1, 3), "d");
  const R = rng(17), sky: V2[] = [[bx + 62, by + bh - 4]];
  for (let x = bx + 62; x < bx + bw - 2;) {
    const w = 3 + R() * 6, h = 5 + R() * 15;
    sky.push([x, by + bh - 4 - h], [x + w, by + bh - 4 - h]);
    x += w; sky.push([x, by + bh - 4]);
  }
  add(sky.map(([x, y]) => [Math.min(x, bx + bw - 2), y] as V2), "f");
  add([[bx + 60, by + bh - 4], [bx + bw - 2, by + bh - 4]], "f");
  add(circ(bx + bw - 22, by + 7, 2.6, 18), "f");
  add([[bx + 5, by + 12], [bx + 32, by + 12]], "d");
  add([[bx + 5, by + 16], [bx + 44, by + 16]], "f"); add([[bx + 5, by + 19], [bx + 38, by + 19]], "f");
  add(rrect(bx + 5, by + 22.5, 14, 4.5, 2.25, 3), "d");
  add([[bx + 9.5, by + 23.6], [bx + 12.2, by + 24.75], [bx + 9.5, by + 25.9], [bx + 9.5, by + 23.6]], "f");
  // Continue watching: posters, the second with its progress bar.
  add([[sx + 5, sy + 44], [sx + 26, sy + 44]], "f");
  const pw = 12, ph = 18, pg = 3.6, py = sy + 47;
  const progress: V2 = [sx + 5 + pw + pg + pw * 0.58, py + ph + 2.4];
  for (let i = 0; i < 9; i++) {
    const x = sx + 5 + i * (pw + pg);
    for (const run of clipIn(rrect(x, py, pw, ph, 0.8, 2), screen)) add(run, "d");
    const k = R();
    const motif: V2[] = k < 0.33 ? [[x + 2, py + ph - 5], [x + pw - 2, py + ph - 5]] : k < 0.66 ? circ(x + pw / 2, py + 7, 2.4, 14) : [[x + 1.6, py + 6], [x + 6, py + 1.6]];
    for (const run of clipIn(motif, screen)) add(run, "f");
    if (i === 1) { add([[x, py + ph + 2.4], [x + pw, py + ph + 2.4]], "f"); add([[x, py + ph + 2.4], progress], "o"); }
  }
  add([[sx + 5, sy + 72], [sx + 22, sy + 72]], "f");
  for (let i = 0; i < 9; i++) for (const run of clipIn(rrect(sx + 5 + i * (pw + pg), sy + 75, pw, ph, 0.8, 2), screen)) add(run, "d");
  // The cable runs down inside the wall to the console.
  for (const d of dashes([170, ty + th + 2], [170, 191])) add(d, "f");
  // The console: top, body with three fluted doors, tapered legs.
  add(rect(80, 198, 180, 4), "o");
  add(rect(83, 202, 174, 32), "o");
  for (const x of [141, 199]) add([[x, 202], [x, 234]], "d");
  for (const [a, b] of [[83, 141], [141, 199], [199, 257]]) for (let x = a + 3.2; x < b - 1.6; x += 3.2) add([[x, 205], [x, 231]], "f");
  for (const x of [138, 144, 196, 202]) add(circ(x, 218, 0.8, 10), "d");
  for (const x of [88, 252]) add([[x, 234], [x + 1.5, FLOOR], [x + 4, FLOOR], [x + 5.5, 234]], "o");
  // On the console: the box (93 x 31 mm) and the remote lying beside it.
  add(rrect(165.35, 194.9, 9.3, 3.1, 0.7, 3), "o");
  add(circ(170, 196.6, 0.25, 6), "d");
  add(rrect(186, 197.1, 13.6, 0.9, 0.45, 2), "d");
  // A floor lamp between the console and the sofa.
  add(rrect(272, 247, 20, 3, 1.5, 3), "o");
  add([[282, 247], [282, 118]], "d");
  add([[272, 118], [292, 118], [288.5, 96], [275.5, 96], [272, 118]], "o");
  add([[282, 96], [282, 118]], "f");
  // The sofa, side on, facing the screen.
  add(rounded([[312, 243], [312, 188], [380, 188], [392, 160], [410, 164], [410, 243], [312, 243]], 7), "o");
  add(rounded([[315.5, 240], [315.5, 191.5], [377, 191.5]], 5), "f");
  add(bezier([358, 188], [359, 177], [374, 171], [384, 179], 20), "d");
  for (const x of [317, 401]) add([[x, 243], [x + 1.2, FLOOR], [x + 3.6, FLOOR], [x + 4.8, 243]], "o");
  // The line of sight from the seat to the picture.
  add([[364, 136], [246, 113]], "c");
  const callouts: Callout[] = [
    { from: [tx + tw, ty + 14, 0], n: "television", d: [16, -22] },
    { from: [progress[0], progress[1], 0], n: "progress", d: [-18, 40] },
    { from: [165.35, 196, 0], n: "box", d: [-18, -26] },
    { from: [410, 205, 0], n: "sofa", d: [14, 18] },
  ];
  return { lines, proj: flat, callouts };
}

// FIG. The remote standing upright beside a fan of three films. Plan view, mm.
export function figPrimeCard(): Fig {
  const { lines, add } = sheet();
  const RW = 35.4, RL = 136, c = RW / 2;
  add(rrect(0, 0, RW, RL, 9, 10), "o");
  add(rrect(1.4, 1.4, RW - 2.8, RL - 2.8, 7.6, 10), "f");
  add(circ(c, 24.5, 14.2, 72), "d"); add(circ(c, 24.5, 13, 72), "f"); add(circ(c, 24.5, 6.3, 48), "d");
  add(circ(29.4, 6.2, 2.4, 24), "d");
  add([[27.9, 5.3], [27.9, 7.1]], "f");
  const L = 9.6, Rt = 25.8, r = 5.6;
  for (const [u, v] of [[L, 49], [Rt, 49], [L, 63.5], [L, 78]]) add(circ(u, v, r, 36), "d");
  add(rrect(Rt - r, 57.9, 2 * r, 25.7, r, 8), "d");
  add([[L + 1.1, 46.8], [L - 1.1, 49], [L + 1.1, 51.2]], "f");
  add(rect(Rt - 2.4, 47.2, 4.8, 3.2), "f"); add([[Rt - 1.2, 51.6], [Rt + 1.2, 51.6]], "f");
  add([[L - 2.6, 61.9], [L - 0.4, 63.5], [L - 2.6, 65.1], [L - 2.6, 61.9]], "f"); add([[L + 0.9, 61.9], [L + 0.9, 65.1]], "f"); add([[L + 2.2, 61.9], [L + 2.2, 65.1]], "f");
  add([[L - 2, 77.1], [L - 0.9, 77.1], [L + 0.5, 75.9], [L + 0.5, 80.1], [L - 0.9, 78.9], [L - 2, 78.9], [L - 2, 77.1]], "f");
  add([[L + 1.4, 76.6], [L + 3, 79.4]], "f");
  add([[Rt - 1.6, 62.6], [Rt + 1.6, 62.6]], "f"); add([[Rt, 61], [Rt, 64.2]], "f"); add([[Rt - 1.6, 78.8], [Rt + 1.6, 78.8]], "f");
  // Its width and length.
  add([[0, RL + 3], [0, RL + 17]], "m"); add([[RW, RL + 3], [RW, RL + 17]], "m");
  add([[0, RL + 12], [RW, RL + 12]], "m", { label: "35.4", at: [c, RL + 12, 0], off: [0, 13], ticks: true });
  add([[-3, 0], [-17, 0]], "m"); add([[-3, RL], [-17, RL]], "m");
  add([[-12, 0], [-12, RL]], "m", { label: "136", at: [-12, RL / 2, 0], off: [-20, 0], ticks: true });
  // Three films fanned from a pivot below them; each hides the ones behind it.
  const piv: V2 = [112, 178], W = 62, H = 93, LIFT = 40;
  const at = (u: number, v: number, deg: number): V2 => {
    const a = (deg * Math.PI) / 180, x = u, y = -(LIFT + v);
    return [piv[0] + x * Math.cos(a) - y * Math.sin(a), piv[1] + x * Math.sin(a) + y * Math.cos(a)];
  };
  const fans = [-15, -3, 9];
  const outline = (deg: number): V2[] => [at(-W / 2, 0, deg), at(W / 2, 0, deg), at(W / 2, H, deg), at(-W / 2, H, deg), at(-W / 2, 0, deg)];
  const masks = fans.map(outline);
  const draw = (i: number, pts: V2[], kind: Kind) => { for (const run of clipOut(pts, masks.slice(i + 1), 0.5)) add(run, kind); };
  const local = (deg: number, pts: V2[]) => pts.map(([u, v]) => at(u, v, deg));
  fans.forEach((deg, i) => {
    draw(i, outline(deg), "o");
    draw(i, local(deg, rect(-W / 2 + 3, 3, W - 6, H - 6)), "f");
    draw(i, local(deg, [[-20, 13], [20, 13]]), "d");
    draw(i, local(deg, [[-13, 8.5], [13, 8.5]]), "f");
    if (i === 0) for (const rr of [6, 12, 18]) draw(i, local(deg, circ(0, 58, rr, 40)), "f");
    if (i === 1) draw(i, local(deg, [[-28, 30], [-16, 48], [-8, 38], [6, 62], [16, 46], [28, 54]]), "f");
    if (i === 2) {
      draw(i, local(deg, [[-28, 32], [28, 32]]), "f");
      draw(i, local(deg, circ(13, 64, 8, 32)), "f");
      draw(i, local(deg, circ(-10, 45.5, 2.4, 16)), "f");
      draw(i, local(deg, [[-10, 43], [-10, 34]]), "f");
      draw(i, local(deg, [[-10, 34], [-12.5, 32]]), "f"); draw(i, local(deg, [[-10, 34], [-7.5, 32]]), "f");
      draw(i, local(deg, [[-13.5, 40.5], [-6.5, 40.5]]), "f");
    }
  });
  const front = at(W / 2, H * 0.42, fans[2]);
  const callouts: Callout[] = [
    { from: [c + 14.2, 24.5, 0], n: "clickpad", d: [16, -18] },
    { from: [RW, 108, 0], n: "remote", d: [16, 22] },
    { from: [front[0], front[1], 0], n: "films", d: [14, 22] },
  ];
  return { lines, proj: flat, callouts };
}

// FIG. Prime on the web: a film playing in the browser on a laptop, letterboxed,
// with the scrubber, the controls and the full-screen corner. Three-quarter view.
export function figWebPlayer(): Fig {
  const th = -0.36, P = axo(th, 0.4);
  const lines: Line[] = [];
  const out = (pts: V2[], kind: Kind) => lines.push({ pts3: pts.map(([x, y]) => [x, y, 0] as V3), kind });
  const BW = 312.6, BD = 221.2, BT = 10, zh = -BD + 5;
  // The lid, opened back past upright; (u, v) on it run across and up from the hinge.
  const beta = (72 * Math.PI) / 180, LH = 216;
  const lid = (u: number, v: number): V2 => P([u, BT + v * Math.sin(beta), zh - v * Math.cos(beta)]);
  const lidOutline = rrect(0, 0, BW, LH, 9, 6).map(([u, v]) => lid(u, v));
  // Screen content in screen coordinates (x across, y down from the top of the glass).
  const SX0 = 7, SY0 = LH - 7, SWD = BW - 14, SHT = LH - 16;
  const scr = (x: number, y: number): V2 => lid(SX0 + x, SY0 - y);
  const S = (pts: V2[], kind: Kind) => out(pts.map(([x, y]) => scr(x, y)), kind);
  // The base: outline, front and side edges, keyboard and trackpad, hidden behind the lid where it passes.
  const foot = rrect(0, -BD, BW, BD, 9, 6);
  const top = foot.map(([x, z]) => P([x, BT, z]));
  const hide = (pts: V2[], kind: Kind) => { for (const run of clipOut(pts, [lidOutline], 0.8)) out(run, kind); };
  hide(top, "o");
  const st = Math.sin(th), ct = Math.cos(th), pts = foot.slice(0, -1), n = pts.length;
  const cx = BW / 2, cz = -BD / 2;
  const faces = pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    let nx = -(b[1] - a[1]), nz = b[0] - a[0];
    if (nx * (p[0] - cx) + nz * (p[1] - cz) < 0) { nx = -nx; nz = -nz; }
    return -nx * st + nz * ct > 0;
  });
  let run: V2[] = [];
  const start = faces.findIndex((f, i) => !f && faces[(i + 1) % n]);
  for (let k = 1; k <= n; k++) {
    const i = (start + k) % n, p = pts[i];
    if (faces[i]) run.push(P([p[0], 0, p[1]]));
    if (faces[i] !== faces[(i + 1) % n]) {
      hide([P([p[0], 0, p[1]]), P([p[0], BT, p[1]])], "o");
      if (!faces[(i + 1) % n] && run.length) { hide(run, "o"); run = []; }
    }
  }
  if (run.length) hide(run, "o");
  const kx0 = 24, kw = 18.3, kg = 1.6;
  const rows: [number, number][] = [[-206, 8], [-195, 15], [-177.5, 15], [-160, 15], [-142.5, 15], [-125, 15]];
  rows.forEach(([z0, d], ri) => {
    for (let i = 0; i < 14; i++) {
      const x = kx0 + i * (kw + kg);
      if (ri === 5 && i > 3 && i < 9) { if (i === 4) out(rect(x, z0, 5 * kw + 4 * kg, d).map(([a, b]) => P([a, BT, b])), "f"); continue; }
      out(rect(x, z0, kw, d).map(([a, b]) => P([a, BT, b])), "f");
    }
  });
  out(rrect(88.8, -98, 135, 86, 4, 4).map(([x, z]) => P([x, BT, z])), "d");
  // The lid and its glass, with the camera notch.
  out(lidOutline, "o");
  out(rrect(SX0 - 1, LH - SHT - 8, SWD + 2, SHT + 2, 4, 4).map(([u, v]) => lid(u, v)), "d");
  S([[SWD / 2 - 9, 0], [SWD / 2 - 9, 5], [SWD / 2 + 9, 5], [SWD / 2 + 9, 0]], "d");
  // The browser window and its bar.
  S([[SWD / 2 + 14, 3], [SWD - 6, 3]], "f"); S([[6, 3], [SWD / 2 - 14, 3]], "f");
  S(rrect(10, 9, SWD - 20, SHT - 14, 4, 4), "d");
  for (const x of [18, 25, 32]) S(circ(x, 16, 1.8, 14), "f");
  S(rrect(SWD / 2 - 50, 12.5, 100, 7, 3.5, 4), "f");
  S([[SWD / 2 - 30, 16], [SWD / 2 + 30, 16]], "f");
  S([[10, 24], [SWD - 10, 24]], "d");
  // The player: the frame, the film letterboxed inside it.
  const vx0 = 22, vx1 = SWD - 22, vy0 = 30, vy1 = SHT - 10;
  S(rect(vx0, vy0, vx1 - vx0, vy1 - vy0), "d");
  const pa = 40, pb = 146;
  S([[vx0, pa], [vx1, pa]], "f"); S([[vx0, pb], [vx1, pb]], "f");
  // The scene: a low sun on the horizon, hills behind, one figure walking.
  const hz = 122;
  S([[vx0, hz], [vx1, hz]], "f");
  S(arc(92, hz, 13, Math.PI, Math.PI * 2, 28), "f");
  S(bezier([vx0, hz - 6], [80, hz - 26], [130, hz - 4], [170, hz - 14], 30), "f");
  S(bezier([170, hz - 14], [205, hz - 24], [235, hz - 8], [vx1, hz - 16], 24), "f");
  S(circ(196, hz - 21, 2.6, 16), "d");
  S([[196, hz - 18.4], [195, hz - 9]], "d");
  S([[195, hz - 9], [191.5, hz]], "d"); S([[195, hz - 9], [198.5, hz]], "d");
  S([[195.7, hz - 15], [191.6, hz - 11]], "d"); S([[195.7, hz - 15], [199.8, hz - 12]], "d");
  S([[198.5, hz], [214, hz + 6]], "f");
  // The controls under the picture.
  const ky = 160, kx = vx0 + 70;
  S([[vx0 + 10, ky], [kx - 2.2, ky]], "o"); S(circ(kx, ky, 2.2, 16), "d"); S([[kx + 2.2, ky], [vx1 - 10, ky]], "f");
  const cy = ky + 12;
  S(rect(vx0 + 10, cy - 3.6, 1.8, 7.2), "d"); S(rect(vx0 + 14, cy - 3.6, 1.8, 7.2), "d");
  S([[vx0 + 26, cy - 1.6], [vx0 + 28, cy - 1.6], [vx0 + 31, cy - 3.8], [vx0 + 31, cy + 3.8], [vx0 + 28, cy + 1.6], [vx0 + 26, cy + 1.6], [vx0 + 26, cy - 1.6]], "d");
  S(arc(vx0 + 31, cy, 3.4, -0.8, 0.8, 10), "f"); S(arc(vx0 + 31, cy, 5.6, -0.8, 0.8, 10), "f");
  S([[vx0 + 44, cy], [vx0 + 60, cy]], "f");
  const fxr = vx1 - 16, fy = cy;
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) S([[fxr + sx * 5, fy + sy * 1.2], [fxr + sx * 5, fy + sy * 3.6], [fxr + sx * 2.6, fy + sy * 3.6]], "d");
  const callouts: Callout[] = [
    { from: [...scr(vx1, 70), 0] as V3, n: "film", d: [16, -20] },
    { from: [...scr(SWD / 2 + 50, 16), 0] as V3, n: "browser", d: [18, -6] },
    { from: [...scr(fxr + 5, fy + 3.6), 0] as V3, n: "full screen", d: [16, 30] },
    { from: [...P([BW, BT / 2, -40]), 0] as V3, n: "laptop", d: [14, 18] },
  ];
  return { lines, proj: flat, callouts };
}
