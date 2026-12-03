// More Flux figures, each made for one place on the site: the headset and webcam
// a call is made with (the home page card), and a voice room as a diagram (the
// Flux page's voice feature): four people joined through one hub that takes the
// room out of each voice, a volume for each person, one screen shared, and music
// everyone hears in sync.
import { type Callout, type Fig, type Kind, type Line, type V2, type V3, arc, arrow, bezier, circ, clipOut, rng, rrect } from "./geom";

function sheet() {
  const lines: Line[] = [];
  const add = (pts: V2[], kind: Kind, extra: Partial<Line> = {}) => lines.push({ pts3: pts.map(([x, y]) => [x, y, 0] as V3), kind, ...extra });
  return { lines, add };
}
const flat = (p: V3): V2 => [p[0], p[1]];

// An ellipse turned by a, as a closed polyline.
const ellipse = (cx: number, cy: number, rx: number, ry: number, a = 0, n = 40): V2[] =>
  Array.from({ length: n + 1 }, (_, k) => {
    const t = (k / n) * Math.PI * 2, x = rx * Math.cos(t), y = ry * Math.sin(t);
    return [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)] as V2;
  });

// Dashes along any polyline, by length.
function dashed(pts: V2[], on = 4, off = 3): V2[][] {
  const out: V2[][] = [];
  let cur: V2[] = [pts[0]], drawing = true, left = on;
  for (let k = 1; k < pts.length; k++) {
    let [ax, ay] = pts[k - 1];
    const [bx, by] = pts[k];
    let seg = Math.hypot(bx - ax, by - ay);
    while (seg > 0) {
      const step = Math.min(seg, left), t = step / seg;
      const p: V2 = [ax + (bx - ax) * t, ay + (by - ay) * t];
      if (drawing) cur.push(p);
      ax = p[0]; ay = p[1]; seg -= step; left -= step;
      if (left <= 1e-9) {
        if (drawing && cur.length > 1) out.push(cur);
        drawing = !drawing; left = drawing ? on : off; cur = [p];
      }
    }
  }
  if (drawing && cur.length > 1) out.push(cur);
  return out;
}

// A band of constant width along a centre line: its two edges.
function band(c: V2[], w: number): [V2[], V2[]] {
  const a: V2[] = [], b: V2[] = [];
  c.forEach((p, i) => {
    const q = c[Math.min(i + 1, c.length - 1)], o = c[Math.max(i - 1, 0)];
    const dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    a.push([p[0] + nx * w / 2, p[1] + ny * w / 2]); b.push([p[0] - nx * w / 2, p[1] - ny * w / 2]);
  });
  return [a, b];
}

// FIG. The headset for a call, side on and turned a little so the band reads, with
// its boom microphone, and a small webcam that clips to a screen.
export function figHeadset(): Fig {
  const { lines, add } = sheet();
  const C: V2 = [120, 170];
  // The near ear cup: the cushion's rim around the shell, the shell, its inner plate and vent.
  const cushion = rrect(C[0] - 41, C[1] - 50, 82, 100, 36, 10);
  const shell = rrect(C[0] - 35, C[1] - 44, 70, 88, 30, 10);
  // Behind it: the far cup and the far half of its yoke, hidden where the near cup passes.
  const far: V2 = [C[0] + 62, C[1] - 8];
  for (const r of clipOut(rrect(far[0] - 41, far[1] - 50, 82, 100, 36, 10), [cushion], 0.5)) add(r, "d");
  for (const r of clipOut(rrect(far[0] - 35, far[1] - 44, 70, 88, 30, 10), [cushion], 0.5)) add(r, "f");
  for (const r of clipOut(arc(far[0], far[1] - 10, 46, -Math.PI / 2, 0, 24), [cushion], 0.5)) add(r, "d");
  add([[far[0] - 2, far[1] - 56], [far[0] - 2, far[1] - 92]], "d"); add([[far[0] + 4, far[1] - 56], [far[0] + 4, far[1] - 92]], "d");
  add(cushion, "d");
  add(shell, "o");
  add(rrect(C[0] - 24, C[1] - 33, 48, 66, 20, 8), "f");
  for (const [dy, w] of [[14, 16], [18, 20], [22, 20], [26, 16]]) add([[C[0] - w / 2, C[1] + dy], [C[0] + w / 2, C[1] + dy]], "f");
  // The near yoke round the top of the cup, its two pivots, and the slider up into the band.
  add(arc(C[0], C[1] - 10, 48, Math.PI, Math.PI * 2, 48), "o");
  add(arc(C[0], C[1] - 10, 42, Math.PI, Math.PI * 2, 48), "d");
  for (const x of [C[0] - 45, C[0] + 45]) { add(circ(x, C[1] - 10, 4.2, 20), "d"); add(circ(x, C[1] - 10, 1.4, 10), "f"); }
  add([[C[0] - 3, C[1] - 58], [C[0] - 3, C[1] - 92]], "o"); add([[C[0] + 3, C[1] - 58], [C[0] + 3, C[1] - 92]], "o");
  for (let y = C[1] - 88; y < C[1] - 62; y += 4) add([[C[0] - 1.6, y], [C[0] + 1.6, y]], "f");
  // The headband: up from the near slider, over the head, down to the far one.
  const crown = bezier([C[0], C[1] - 92], [C[0] - 6, C[1] - 210], [far[0] + 10, C[1] - 228], [far[0] + 1, far[1] - 92], 60);
  const [ba, bb] = band(crown, 9);
  add(ba, "o"); add(bb, "o");
  add(band(crown, 4)[1], "f");
  // The boom: from a pivot at the front of the cup, forward and down to the mouth.
  const piv: V2 = [C[0] - 28, C[1] + 26];
  add(circ(piv[0], piv[1], 6, 28), "d"); add(circ(piv[0], piv[1], 2.4, 14), "f");
  const boom = bezier(piv, [piv[0] - 26, piv[1] + 34], [piv[0] - 54, piv[1] + 44], [piv[0] - 74, piv[1] + 40], 40);
  const [ea, eb] = band(boom, 4.4);
  add(ea.slice(3), "o"); add(eb.slice(3), "o");
  const tip = boom[boom.length - 1], prev = boom[boom.length - 4], ang = Math.atan2(tip[1] - prev[1], tip[0] - prev[0]);
  const foam = ellipse(tip[0] + Math.cos(ang) * 9, tip[1] + Math.sin(ang) * 9, 12, 8.5, ang, 40);
  add(foam, "o");
  const R = rng(5);
  for (let i = 0; i < 30; i++) {
    const t = R() * Math.PI * 2, r = Math.sqrt(R()) * 0.78, x = 12 * r * Math.cos(t), y = 8.5 * r * Math.sin(t);
    const cx = tip[0] + Math.cos(ang) * 9 + x * Math.cos(ang) - y * Math.sin(ang), cy = tip[1] + Math.sin(ang) * 9 + x * Math.sin(ang) + y * Math.cos(ang);
    add([[cx - 0.5, cy], [cx + 0.5, cy]], "f");
  }
  // The cable out of the cup, ending in its plug.
  const cable = bezier([C[0] + 8, C[1] + 50], [C[0] + 12, C[1] + 80], [C[0] - 20, C[1] + 86], [C[0] - 22, C[1] + 112], 30);
  add(cable, "d");
  add(rrect(C[0] - 26, C[1] + 112, 8, 14, 1.6, 3), "o"); add(rrect(C[0] - 24.5, C[1] + 126, 5, 5, 0.6, 2), "d");
  // The webcam, on its clip.
  const W: V2 = [258, 252];
  add(rrect(W[0] - 32, W[1] - 12, 64, 24, 12, 8), "o");
  add(circ(W[0], W[1], 9, 36), "o"); add(circ(W[0], W[1], 6, 30), "d"); add(circ(W[0], W[1], 2.6, 16), "f");
  add(arc(W[0], W[1], 4.2, Math.PI * 1.1, Math.PI * 1.45, 8), "f");
  for (const x of [W[0] - 22, W[0] + 22]) add(circ(x, W[1], 0.9, 8), "f");
  add(circ(W[0] + 14, W[1] - 7, 1, 8), "d");
  add([[W[0] - 2, W[1] + 12], [W[0] - 2, W[1] + 16]], "d"); add([[W[0] + 2, W[1] + 12], [W[0] + 2, W[1] + 16]], "d");
  add(circ(W[0], W[1] + 19, 2.6, 16), "d");
  add([[W[0] - 1.6, W[1] + 21], [W[0] - 15, W[1] + 38], [W[0] - 11, W[1] + 41]], "o");
  add([[W[0] + 1.8, W[1] + 21], [W[0] + 20, W[1] + 52], [W[0] + 16, W[1] + 54]], "o");
  const callouts: Callout[] = [
    { from: [ba[46][0], ba[46][1], 0], n: "headband", d: [18, 12] },
    { from: [C[0] + 30, C[1] + 44, 0], n: "ear cup", d: [16, 24] },
    { from: [tip[0] + Math.cos(ang) * 9, tip[1] + 8, 0], n: "microphone", d: [-12, 28] },
    { from: [W[0] + 32, W[1], 0], n: "webcam", d: [14, 18] },
  ];
  return { lines, proj: flat, callouts };
}

// A person in a headset, as a small glyph centred on the head.
function person(add: (p: V2[], k: Kind) => void, x: number, y: number) {
  add(circ(x, y, 8.5, 28), "d");
  add(arc(x, y + 31, 20, Math.PI * 1.18, Math.PI * 1.82, 20), "d");
  add(arc(x, y, 12, Math.PI * 1.1, Math.PI * 1.9, 20), "o");
  add(rrect(x - 14.5, y - 4, 4.5, 9.5, 2, 3), "o"); add(rrect(x + 10, y - 4, 4.5, 9.5, 2, 3), "o");
  add(bezier([x - 12, y + 5.5], [x - 12, y + 11], [x - 7, y + 12.5], [x - 3.6, y + 10.6], 12), "d");
  add(circ(x - 3, y + 10.2, 1.3, 10), "d");
}

// FIG. A voice room: four people joined through one hub that strips the room
// out of each voice, a volume for each, one screen shared, and shared music.
export function figVoiceRoom(): Fig {
  const { lines, add } = sheet();
  // The hub, with noisy speech going in and a clean line coming out.
  add(circ(0, 0, 26, 64), "o"); add(circ(0, 0, 21, 56), "f");
  const R = rng(9), noisy: V2[] = [];
  for (let x = -15; x <= -3; x += 0.8) noisy.push([x, (R() - 0.5) * 8]);
  add(noisy, "d");
  add(Array.from({ length: 25 }, (_, k) => { const x = 3 + k * 0.5; return [x, -3.4 * Math.sin(((x - 3) / 12) * Math.PI * 2)] as V2; }), "d");
  add([[-1.6, -2.2], [0.6, 0], [-1.6, 2.2]], "f");
  // Four people, each joined to the hub, each with their own volume.
  const P: V2[] = [[-170, -70], [170, -70], [-170, 80], [170, 80]], levels = [0.72, 0.46, 0.86, 0.3];
  const knobs: V2[] = [];
  P.forEach(([x, y], i) => {
    person(add, x, y);
    const dx = -x, dy = -y, l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l;
    add([[x + ux * 30, y + uy * 30], [-ux * 30, -uy * 30]], "d");
    const fy = y + 42, f0 = x - 18, f1 = x + 18, k = f0 + (f1 - f0) * levels[i];
    add([[f0, fy], [f1, fy]], "f");
    add([[f0, fy - 2], [f0, fy + 2]], "f"); add([[f1, fy - 2], [f1, fy + 2]], "f");
    add(rrect(k - 2, fy - 4.5, 4, 9, 1.2, 2), "d");
    add([[f0 - 9, fy - 1.4], [f0 - 7.4, fy - 1.4], [f0 - 5.4, fy - 3.2], [f0 - 5.4, fy + 3.2], [f0 - 7.4, fy + 1.4], [f0 - 9, fy + 1.4], [f0 - 9, fy - 1.4]], "f");
    knobs.push([k, fy + 4.5]);
  });
  // One of them shares a screen: the monitor beside them, streamed to the hub.
  const mx = 128, my = -160, mw = 42, mh = 27;
  add(rrect(mx, my, mw, mh, 2, 3), "o"); add(rrect(mx + 2.2, my + 2.2, mw - 4.4, mh - 4.4, 1, 2), "d");
  for (const [a, b, yy] of [[6, 22, 8], [6, 30, 12], [6, 26, 16], [6, 18, 20]]) add([[mx + a, my + yy], [mx + b, my + yy]], "f");
  add(rrect(mx + 25, my + 6, 11, 14, 0.6, 2), "f");
  add([[mx + mw / 2, my + mh], [mx + mw / 2, my + mh + 7]], "o"); add([[mx + mw / 2 - 9, my + mh + 7], [mx + mw / 2 + 9, my + mh + 7]], "o");
  const share = bezier([mx - 3, my + 14], [70, -150], [30, -92], [14, -23], 40);
  add(share, "d");
  const sh = share[share.length - 1], sp = share[share.length - 3];
  for (const a of arrow(sp, sh, 6)) add(a, "d");
  // Resolution and frame rate of the shared screen, as dimensions.
  add([[mx + mw + 3, my], [mx + mw + 15, my]], "m"); add([[mx + mw + 3, my + mh], [mx + mw + 15, my + mh]], "m");
  add([[mx + mw + 11, my], [mx + mw + 11, my + mh]], "m", { label: "1080", at: [mx + mw + 11, my + mh / 2, 0], off: [22, 0], ticks: true });
  const s0 = share[14], s1 = share[20];
  add([[s0[0], s0[1] - 7], [s1[0], s1[1] - 7]], "m", { label: "60", at: [(s0[0] + s1[0]) / 2, (s0[1] + s1[1]) / 2 - 7, 0], off: [0, -12], ticks: true });
  // The music everyone in the room hears together, joined to each of them.
  const M: V2 = [0, 150];
  add(circ(M[0], M[1], 14, 48), "o");
  add(ellipse(M[0] - 3.2, M[1] + 5, 3.5, 2.5, -0.35, 20), "d");
  add([[M[0] + 0.2, M[1] + 4.2], [M[0] + 0.2, M[1] - 8.5]], "d");
  add(bezier([M[0] + 0.2, M[1] - 8.5], [M[0] + 3, M[1] - 7], [M[0] + 7, M[1] - 5], [M[0] + 5.2, M[1] - 1], 10), "d");
  const links: V2[][] = [
    bezier([M[0] - 16, M[1] - 2], [-120, 160], [-256, 96], [-200, -64], 60),
    bezier([M[0] + 16, M[1] - 2], [120, 160], [256, 96], [200, -64], 60),
    [[M[0] - 12, M[1] - 8], [-146, 101]],
    [[M[0] + 12, M[1] - 8], [146, 101]],
  ];
  for (const l of links) for (const d of dashed(l.length > 2 ? l : [l[0], l[1]])) add(d, "f");
  const callouts: Callout[] = [
    { from: [19, 18, 0], n: "hub", d: [24, 28] },
    { from: [knobs[2][0], knobs[2][1], 0], n: "volume", d: [-14, 24] },
    { from: [mx + mw / 2 + 9, my + mh + 7, 0], n: "screen", d: [14, 20] },
    { from: [M[0] + 14, M[1] + 2, 0], n: "music", d: [18, 16] },
  ];
  return { lines, proj: flat, callouts };
}
