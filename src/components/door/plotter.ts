// Patent-style drawings of the rack hardware, plotted live by a pen: the stack of
// switch, gateway and modem in an axonometric view (FIG. 1), an enlarged front
// view of the switch's display and first eight ports (FIG. 2), and the ceiling
// access point in plan and elevation (FIG. 3). Each is drawn, held, faded, and
// the next begins. Dimensions are the hardware's own, in millimetres.
//
// Framework-free: startPlotter(canvas, pen) draws into two stacked canvases sized
// to their parent and returns a function that stops it.

type V2 = [number, number];
type V3 = [number, number, number];
type Kind = "o" | "d" | "f" | "m" | "c";
type Line = { pts3: V3[]; kind: Kind; label?: string; at?: V3; off?: V2; ticks?: boolean; small?: boolean };
type Callout = { from: V3; n: string; up?: boolean };
type Fig = { lines: Line[]; proj: (p: V3) => V2; callouts: Callout[]; fig: string };
type Seg = {
  pts: V2[]; cum: number[]; len: number; start: number; kind: Kind; ticks?: boolean;
  label?: string; lp?: V2; small?: boolean; ref?: boolean;
};

const TAU = Math.PI * 2;

function rj45(x: number, y: number, w: number, h: number, up: boolean): V2[] {
  // Jack opening: a wide upper part over a narrower latch slot (flipped when up is false).
  const top = y + h * 0.22, bot = y + h * 0.78;
  return up
    ? [[x, top], [x + w * 0.3, top], [x + w * 0.3, y], [x + w * 0.7, y], [x + w * 0.7, top], [x + w, top], [x + w, y + h], [x, y + h], [x, top]]
    : [[x, y], [x + w, y], [x + w, bot], [x + w * 0.7, bot], [x + w * 0.7, y + h], [x + w * 0.3, y + h], [x + w * 0.3, bot], [x, bot], [x, y]];
}
const rect = (x: number, y: number, w: number, h: number): V2[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
function rrect(x: number, y: number, w: number, h: number, r: number, n = 5): V2[] {
  const p: V2[] = [];
  const cs: [number, number, number][] = [[x + w - r, y + r, -0.25], [x + w - r, y + h - r, 0], [x + r, y + h - r, 0.25], [x + r, y + r, 0.5]];
  for (const [cx, cy, a0] of cs) for (let k = 0; k <= n; k++) { const a = (a0 + (k / n) * 0.25) * TAU; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  p.push(p[0]);
  return p;
}
const circ = (cx: number, cy: number, r: number, n = 48): V2[] =>
  Array.from({ length: n + 1 }, (_, k) => [cx + r * Math.cos((k / n) * TAU), cy + r * Math.sin((k / n) * TAU)] as V2);

// The three rack units, front-face features in mm from each unit's top-left.
const PITCH = 44.45, UH = 43.7, UW = 442.4;
const VENTS: V2[] = [[33.6, 104], [107, 180], [184, 259], [262, 338], [341, 438]];
function display(x: number, y: number): V2[][] {
  return [
    rrect(x, y, 21.5, 22.5, 2.2), circ(x + 10.75, y + 11.25, 4.4),
    [[x + 10.75, y + 1.5], [x + 10.75, y + 6.6]], [[x + 10.75, y + 15.9], [x + 10.75, y + 21]],
    [[x + 1.4, y + 11.25], [x + 6.1, y + 11.25]], [[x + 15.4, y + 11.25], [x + 20.1, y + 11.25]],
  ];
}
const UNITS: { depth: number; face: () => V2[][] }[] = [
  { depth: 327.6, face: () => {
    const f = [...display(4, 11)];
    for (const g of [33.6, 146, 262.8]) for (let i = 0; i < 8; i++) f.push(rj45(g + i * 13.6, 21.3, 12.2, 12.6, true));
    f.push(rect(386.8, 25.8, 15.6, 12.3), rect(388.8, 27.8, 11.6, 8.3), rect(404.4, 25.8, 15.6, 12.3), rect(406.4, 27.8, 11.6, 8.3));
    f.push(circ(428, 36, 0.9, 12));
    return f;
  } },
  { depth: 287.7, face: () => {
    const f = [...display(4, 8.4)];
    f.push(rect(178, 7.3, 106.8, 29.1), circ(270, 22, 0.9, 12));
    for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) f.push(rj45(300 + i * 16.6, r ? 23 : 9.5, 14, 12, r === 1));
    f.push(rj45(383, 23.5, 14, 12.3, true));
    f.push(rect(402.8, 10, 16, 11.3), rect(402.8, 25.6, 16, 11.3));
    return f;
  } },
  { depth: 93.2, face: () => [...display(4.9, 8.4), rj45(383, 25.2, 14, 12.5, true)] },
];

function figStack(): Fig {
  const lines: Line[] = [];
  const add = (pts3: V3[], kind: Kind, extra: Partial<Line> = {}) => lines.push({ pts3, kind, ...extra });
  UNITS.forEach((u, k) => {
    const top = -k * PITCH, bot = top - UH, d = -u.depth;
    add([[0, top, 0], [UW, top, 0], [UW, bot, 0], [0, bot, 0], [0, top, 0]], "o");
    add([[UW, top, 0], [UW, top, d], [UW, bot, d], [UW, bot, 0]], "o");
    if (k === 0) add([[0, top, 0], [0, top, d], [UW, top, d]], "o");
    for (const [a, b] of VENTS) add(rect(a, 2.6, b - a, 1.2).map(([x, y]) => [x, top - y, 0] as V3), "d");
    for (const poly of u.face()) add(poly.map(([x, y]) => [x, top - y, 0] as V3), "d");
  });
  const bottom = -(2 * PITCH + UH);
  add([[0, bottom - 6, 0], [0, bottom - 40, 0]], "m");
  add([[UW, bottom - 6, 0], [UW, bottom - 40, 0]], "m");
  add([[0, bottom - 32, 0], [UW, bottom - 32, 0]], "m", { label: "442.4", at: [UW / 2, bottom - 32, 0], off: [0, 14], ticks: true });
  add([[-6, 0, 0], [-40, 0, 0]], "m");
  add([[-6, bottom, 0], [-40, bottom, 0]], "m");
  add([[-32, 0, 0], [-32, bottom, 0]], "m", { label: "132.6", at: [-32, bottom / 2, 0], off: [-26, 0], ticks: true });
  add([[UW + 6, 0, 0], [UW + 40, 0, 0]], "m");
  add([[UW + 6, 0, -327.6], [UW + 40, 0, -327.6]], "m");
  add([[UW + 32, 0, 0], [UW + 32, 0, -327.6]], "m", { label: "327.6", at: [UW + 32, 0, -163.8], off: [22, 0], ticks: true });
  const th = -0.62, ph = 0.42, ct = Math.cos(th), st = Math.sin(th), cp = Math.cos(ph), sp = Math.sin(ph);
  const proj = ([x, y, z]: V3): V2 => { const x1 = x * ct + z * st, z1 = -x * st + z * ct; return [x1, -(y * cp - z1 * sp)]; };
  const callouts: Callout[] = [
    { from: [UW, -UH * 0.5, -200], n: "10" }, { from: [UW, -PITCH - UH * 0.5, -160], n: "20" },
    { from: [UW, -2 * PITCH - UH * 0.5, -60], n: "30" }, { from: [200, -27, 0], n: "12", up: true },
  ];
  return { lines, proj, callouts, fig: "FIG. 1" };
}

function figDetail(): Fig {
  const lines: Line[] = [];
  const add = (pts: V2[], kind: Kind, extra: Partial<Line> = {}) => lines.push({ pts3: pts.map(([x, y]) => [x, -y, 0] as V3), kind, ...extra });
  const X1 = 150;
  // The faceplate, cut by a break line at the right.
  add([[X1, 0], [0, 0], [0, UH], [X1, UH]], "o");
  add([[X1, 0], [X1, 14], [X1 - 3, 18.5], [X1 + 3, 25.2], [X1, 29.7], [X1, UH]], "o");
  add(rect(33.6, 2.6, 104 - 33.6, 1.2), "d");
  add([[107, 2.6], [X1, 2.6]], "d"); add([[107, 3.8], [X1, 3.8]], "d"); add([[107, 2.6], [107, 3.8]], "d");
  for (const poly of display(4, 11)) add(poly, "d");
  for (let i = 0; i < 8; i++) {
    const x = 33.6 + i * 13.6;
    add(rj45(x, 21.3, 12.2, 12.6, true), "d");
    for (let p = 0; p < 8; p++) add([[x + 2.4 + p * 1.06, 30.4], [x + 2.4 + p * 1.06, 32.6]], "f");
    add([[x + 6.1, 36], [x + 6.1, 36.01]], "f", { label: String(i + 1), at: [x + 6.1, -38.4, 0], off: [0, 0], small: true });
  }
  add([[-3, 0], [-26, 0]], "m"); add([[-3, UH], [-26, UH]], "m");
  add([[-20, 0], [-20, UH]], "m", { label: "43.7", at: [-20, -UH / 2, 0], off: [-24, 0], ticks: true });
  add([[39.7, 19], [39.7, -14]], "m"); add([[53.3, 19], [53.3, -14]], "m");
  add([[39.7, -9], [53.3, -9]], "m", { label: "13.6", at: [46.5, 9, 0], off: [0, -14], ticks: true });
  return { lines, proj: ([x, y]) => [x, -y], callouts: [{ from: [14.75, -12, 0], n: "14", up: true }, { from: [95, -33.9, 0], n: "12" }], fig: "FIG. 2" };
}

function figAP(): Fig {
  const lines: Line[] = [];
  const add = (pts: V2[], kind: Kind, extra: Partial<Line> = {}) => lines.push({ pts3: pts.map(([x, y]) => [x, y, 0] as V3), kind, ...extra });
  const R = 103, eb = -R - 50;
  add(circ(0, 0, R, 96), "o"); add(circ(0, 0, R - 3.5, 96), "d"); add(circ(0, 0, 47, 72), "d"); add(circ(0, 0, 3, 16), "d");
  const prof: V2[] = [];
  for (let k = 0; k <= 64; k++) {
    const x = -R + (2 * R * k) / 64, u = Math.abs(x) / R;
    prof.push([x, eb - 46 + 46 * Math.pow(Math.max(0, 1 - Math.pow(u, 3.4)), 0.42)]);
  }
  add([[-R, eb - 46], [R, eb - 46]], "o"); add(prof, "o"); add([[-47, eb - 0.4], [47, eb - 0.4]], "d");
  add([[0, R + 14], [0, eb - 60]], "c");
  add([[-R, -10], [R, -10]], "m", { label: "Ø 206", at: [0, -10, 0], off: [0, 14], ticks: true });
  add([[R + 6, eb - 46], [R + 34, eb - 46]], "m"); add([[R + 6, eb], [R + 34, eb]], "m");
  add([[R + 26, eb - 46], [R + 26, eb]], "m", { label: "46", at: [R + 26, eb - 23, 0], off: [18, 0], ticks: true });
  return { lines, proj: ([x, y]) => [x, -y], callouts: [{ from: [-70, -60, 0], n: "40" }, { from: [30, 34, 0], n: "42", up: true }], fig: "FIG. 3" };
}

const FIGS = [figStack, figDetail, figAP];
const STYLE: Record<Kind, [number, number]> = { o: [0.85, 1], d: [0.55, 0.75], f: [0.4, 0.6], m: [0.38, 0.6], c: [0.3, 0.6] };
const white = (a: number) => `rgba(255,255,255,${a})`;

export function startPlotter(cv: HTMLCanvasElement, fx: HTMLCanvasElement, opts: { still?: boolean } = {}): () => void {
  const ctx = cv.getContext("2d")!, pen = fx.getContext("2d")!;
  const mono = getComputedStyle(document.documentElement).getPropertyValue("--font-mono").trim() || "ui-monospace, Menlo, monospace";
  let W = 0, H = 0, fi = 0, prog = 0, phase: "plot" | "hold" | "fade" = "plot", clock = 0, raf = 0, last = 0;
  let plan: { segs: Seg[]; total: number; speed: number; fig: string; figAt: V2 } = { segs: [], total: 1, speed: 1, fig: "", figAt: [0, 0] };

  function size() {
    const host = cv.parentElement!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = host.clientWidth; H = host.clientHeight;
    for (const c of [cv, fx]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); pen.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  // Where a drawing sits: the right half on wide screens, the lower half on tall ones.
  function frame() {
    if (W / H <= 0.75) return { x: W * 0.07, y: H * 0.44, w: W * 0.86, h: H * 0.42, portrait: true };
    const x = Math.max(W * 0.44, 520);
    return { x, y: H * 0.14, w: Math.min(W * 0.94, W - 24) - x, h: H * 0.72, portrait: false };
  }
  function build() {
    const f = FIGS[fi]();
    const raw = f.lines.map((l) => l.pts3.map(f.proj));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const pts of raw) for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const b = frame(), pad = 40, s = Math.min((b.w - pad * 2) / (x1 - x0), (b.h - pad * 2) / (y1 - y0));
    const ox = b.x + (b.w - (x1 - x0) * s) / 2 - x0 * s, oy = b.y + (b.h - (y1 - y0) * s) / 2 - y0 * s;
    const T = ([x, y]: V2): V2 => [ox + x * s, oy + y * s];
    const segs: Seg[] = [];
    let total = 0;
    const measure = (pts: V2[]) => { let len = 0; const cum = [0]; for (let k = 1; k < pts.length; k++) { len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); cum.push(len); } return { len, cum }; };
    f.lines.forEach((l, i) => {
      const pts = raw[i].map(T), { len, cum } = measure(pts);
      const seg: Seg = { pts, cum, len, start: total, kind: l.kind, ticks: l.ticks };
      if (l.label && l.at && l.off) { const p = T(f.proj(l.at)); seg.label = l.label; seg.lp = [p[0] + l.off[0], p[1] + l.off[1]]; seg.small = l.small; }
      segs.push(seg); total += len + 6;
    });
    // Reference numerals on curved leaders, drawn last.
    for (const c of f.callouts) {
      const a = T(f.proj(c.from)), dx = c.up ? 18 : 46, dy = c.up ? -42 : 20;
      const e: V2 = [a[0] + dx, a[1] + dy], m: V2 = [a[0] + dx * 0.15, a[1] + dy * 0.85];
      const pts: V2[] = [];
      for (let k = 0; k <= 16; k++) { const t = k / 16, u = 1 - t; pts.push([u * u * a[0] + 2 * u * t * m[0] + t * t * e[0], u * u * a[1] + 2 * u * t * m[1] + t * t * e[1]]); }
      const { len, cum } = measure(pts);
      segs.push({ pts, cum, len, start: total, kind: "m", label: c.n, lp: [e[0] + (c.up ? 0 : 10), e[1] + (c.up ? -9 : 4)], ref: true });
      total += len + 6;
    }
    plan = { segs, total, speed: total / 13, fig: f.fig, figAt: b.portrait ? [b.x + pad, b.y + b.h + 4] : [b.x + pad, b.y + b.h - 8] };
  }
  function partial(seg: Seg, upto: number): V2 {
    ctx.beginPath(); ctx.moveTo(seg.pts[0][0], seg.pts[0][1]);
    let end = seg.pts[0];
    for (let k = 1; k < seg.pts.length; k++) {
      if (seg.cum[k] <= upto) { ctx.lineTo(seg.pts[k][0], seg.pts[k][1]); end = seg.pts[k]; continue; }
      const t = (upto - seg.cum[k - 1]) / (seg.cum[k] - seg.cum[k - 1]);
      end = [seg.pts[k - 1][0] + (seg.pts[k][0] - seg.pts[k - 1][0]) * t, seg.pts[k - 1][1] + (seg.pts[k][1] - seg.pts[k - 1][1]) * t];
      ctx.lineTo(end[0], end[1]);
      break;
    }
    ctx.stroke();
    return end;
  }
  function render(alpha: number) {
    ctx.clearRect(0, 0, W, H); pen.clearRect(0, 0, W, H);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    let tip: V2 | null = null;
    for (const seg of plan.segs) {
      if (seg.start > prog) break;
      const [a, w] = STYLE[seg.kind];
      ctx.strokeStyle = white(a * alpha); ctx.lineWidth = w;
      ctx.setLineDash(seg.kind === "c" ? [14, 4, 2, 4] : []);
      const upto = Math.min(seg.len, prog - seg.start), end = partial(seg, upto);
      ctx.setLineDash([]);
      if (upto < seg.len) { tip = end; continue; }
      if (seg.ticks) for (const p of [seg.pts[0], seg.pts[seg.pts.length - 1]]) { ctx.beginPath(); ctx.moveTo(p[0] - 3.5, p[1] + 3.5); ctx.lineTo(p[0] + 3.5, p[1] - 3.5); ctx.stroke(); }
      if (seg.label && seg.lp) {
        const k = Math.min(1, (prog - seg.start - seg.len) / (plan.speed * 0.25));
        ctx.fillStyle = white((seg.ref ? 0.75 : seg.small ? 0.45 : 0.6) * k * alpha);
        ctx.font = `${seg.ref ? 12 : seg.small ? 9 : 10.5}px ${mono}`;
        ctx.textAlign = seg.ref ? "left" : "center"; ctx.textBaseline = "middle";
        ctx.fillText(seg.label, seg.lp[0], seg.lp[1]);
      }
    }
    if (prog >= plan.total) {
      ctx.fillStyle = white(0.5 * alpha); ctx.font = `11px ${mono}`; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
      ctx.fillText(plan.fig.split("").join(" "), plan.figAt[0], plan.figAt[1]);
    }
    if (tip) {
      const g = pen.createRadialGradient(tip[0], tip[1], 0, tip[0], tip[1], 7);
      g.addColorStop(0, white(0.9)); g.addColorStop(0.25, white(0.35)); g.addColorStop(1, white(0));
      pen.fillStyle = g; pen.beginPath(); pen.arc(tip[0], tip[1], 7, 0, TAU); pen.fill();
    }
  }
  function tick(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now; clock += dt;
    if (phase === "plot") { prog = Math.min(plan.total, prog + plan.speed * dt); render(1); if (prog >= plan.total) { phase = "hold"; clock = 0; } }
    else if (phase === "hold") { prog = Math.min(plan.total * 1.04, prog + plan.speed * dt); render(1); if (clock > 6) { phase = "fade"; clock = 0; } }
    else { const a = Math.max(0, 1 - clock / 1.2); render(a); if (a <= 0) { fi = (fi + 1) % FIGS.length; build(); prog = 0; phase = "plot"; } }
    raf = requestAnimationFrame(tick);
  }
  size(); build();
  if (opts.still) { prog = plan.total * 1.04; render(1); }
  else raf = requestAnimationFrame(tick);
  // Keep the drawing's progress across a resize; the geometry is rebuilt to fit.
  const ro = new ResizeObserver(() => { const frac = prog / plan.total; size(); build(); prog = frac * plan.total; render(phase === "fade" ? 0 : 1); });
  ro.observe(cv.parentElement!);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
