// Moving line fields for the product heroes and closing bands, in place of the
// flower video openai.com runs behind its Codex page: white hairlines on black,
// one study per product. Framework-free: startField(canvas, pen, kind) sizes the
// canvases to their parent and returns { stop, pause, resume }.

export type FieldKind = "harmonograph" | "guilloche" | "contours" | "ink";

const TAU = Math.PI * 2;
const white = (a: number) => `rgba(255,255,255,${a})`;

function rng(seed: number) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
// 3D simplex noise (after Stefan Gustavson).
const perm = new Uint8Array(512);
{ const r = rng(1979), p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) perm[i] = p[i & 255]; }
const G3 = [1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1];
function noise3(x: number, y: number, z: number): number {
  const F = 1 / 3, G = 1 / 6, s = (x + y + z) * F;
  const i = Math.floor(x + s), j = Math.floor(y + s), k = Math.floor(z + s), t = (i + j + k) * G;
  const x0 = x - i + t, y0 = y - j + t, z0 = z - k + t;
  let i1, j1, k1, i2, j2, k2;
  if (x0 >= y0) { if (y0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0; } else if (x0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1; } else { i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1; } }
  else { if (y0 < z0) { i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1; } else if (x0 < z0) { i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1; } else { i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0; } }
  const ii = i & 255, jj = j & 255, kk = k & 255;
  const c = (g: number, x: number, y: number, z: number) => { let q = 0.6 - x * x - y * y - z * z; if (q < 0) return 0; q *= q; g = (g % 12) * 3; return q * q * (G3[g] * x + G3[g + 1] * y + G3[g + 2] * z); };
  return 32 * (c(perm[ii + perm[jj + perm[kk]]], x0, y0, z0)
    + c(perm[ii + i1 + perm[jj + j1 + perm[kk + k1]]], x0 - i1 + G, y0 - j1 + G, z0 - k1 + G)
    + c(perm[ii + i2 + perm[jj + j2 + perm[kk + k2]]], x0 - i2 + 2 * G, y0 - j2 + 2 * G, z0 - k2 + 2 * G)
    + c(perm[ii + 1 + perm[jj + 1 + perm[kk + 1]]], x0 - 1 + 3 * G, y0 - 1 + 3 * G, z0 - 1 + 3 * G));
}

type Ctx = { ctx: CanvasRenderingContext2D; pen: CanvasRenderingContext2D; W: number; H: number; dpr: number; f: { cx: number; cy: number; r: number } };
type Study = { frame: (dt: number) => void; still: () => void };

// An engine-turned dial: two engraved layers turning against each other.
function guilloche(s: Ctx): Study {
  const { ctx, f, dpr } = s, R = f.r;
  const layer = (n: number, count: number, amp: number, step: number) => {
    const c = document.createElement("canvas"), S = Math.ceil(R * 2 * dpr) + 4; c.width = c.height = S;
    const g = c.getContext("2d")!; g.setTransform(dpr, 0, 0, dpr, S / 2, S / 2);
    g.beginPath(); g.arc(0, 0, R * 0.985, 0, TAU); g.clip();
    g.strokeStyle = white(0.3); g.lineWidth = 0.55;
    for (let i = 0; i < count; i++) {
      const base = R * (0.06 + 0.94 * (i / count)), a = amp * R * (0.25 + 0.75 * (i / count));
      g.beginPath();
      for (let k = 0; k <= 900; k++) { const th = (k / 900) * TAU, r = base + a * Math.sin(n * th + i * step); if (k) g.lineTo(r * Math.cos(th), r * Math.sin(th)); else g.moveTo(r * Math.cos(th), r * Math.sin(th)); }
      g.stroke();
    }
    return c;
  };
  const A = layer(24, 70, 0.03, 0.21), B = layer(25, 70, 0.03, -0.19);
  let t = 0;
  const render = () => {
    ctx.clearRect(0, 0, s.W, s.H);
    const S = A.width / dpr;
    ctx.save(); ctx.translate(f.cx, f.cy); ctx.globalCompositeOperation = "lighter";
    ctx.save(); ctx.rotate(t * 0.018); ctx.drawImage(A, -S / 2, -S / 2, S, S); ctx.restore();
    ctx.save(); ctx.rotate(-t * 0.027 + 0.3); ctx.drawImage(B, -S / 2, -S / 2, S, S); ctx.restore();
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = white(0.5); ctx.lineWidth = 0.8;
    for (const k of [1.03, 1.075]) { ctx.beginPath(); ctx.arc(0, 0, R * k, 0, TAU); ctx.stroke(); }
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * TAU, l = i % 5 === 0 ? 0.03 : 0.015;
      ctx.strokeStyle = white(i % 5 === 0 ? 0.55 : 0.3);
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * R * 1.035, Math.sin(a) * R * 1.035); ctx.lineTo(Math.cos(a) * R * (1.035 + l), Math.sin(a) * R * (1.035 + l)); ctx.stroke();
    }
    ctx.restore();
  };
  return { frame(dt) { t += dt; render(); }, still() { t = 20; render(); } };
}

// A pen on two dying pendulums over a slowly turning table, one figure at a time.
function harmonograph(s: Ctx): Study {
  const { ctx, pen, f } = s;
  const sets = [[2, 3.006, 3, 2.004], [3, 4.004, 4, 3.002], [1, 3.003, 3, 1.002], [2, 5.005, 5, 2.003], [3, 2.002, 2, 3.004]];
  let si = 0, t = 0, phase: "draw" | "hold" | "fade" = "draw", clock = 0, prev: [number, number] | null = null;
  let p = { f: sets[0], ph: [0, 0, 0, 0], d: 0.0019, rot: 0.0011, A: f.r * 0.5 };
  const begin = () => {
    const r = rng(si * 7919 + 3);
    p = { f: sets[si], ph: [r() * TAU, r() * TAU, r() * TAU, r() * TAU], d: 0.0019, rot: 0.0011 * (r() < 0.5 ? -1 : 1), A: f.r * 0.5 };
    t = 0; phase = "draw"; clock = 0; prev = null; ctx.clearRect(0, 0, s.W, s.H);
  };
  const at = (t: number): [number, number] => {
    const A = p.A * Math.exp(-p.d * t);
    const x = A * (Math.sin(p.f[0] * t + p.ph[0]) + Math.sin(p.f[1] * t + p.ph[1])), y = A * (Math.sin(p.f[2] * t + p.ph[2]) + Math.sin(p.f[3] * t + p.ph[3]));
    const a = p.rot * t, c = Math.cos(a), sn = Math.sin(a);
    return [f.cx + x * c - y * sn, f.cy + x * sn + y * c];
  };
  const END = 3.6 / 0.0019;
  const advance = (steps: number) => {
    ctx.strokeStyle = white(0.26); ctx.lineWidth = 0.6; ctx.beginPath();
    if (!prev) prev = at(0);
    ctx.moveTo(prev[0], prev[1]);
    for (let k = 0; k < steps && t < END; k++) { t += 0.012; prev = at(t); ctx.lineTo(prev[0], prev[1]); }
    ctx.stroke();
  };
  begin();
  return {
    frame(dt) {
      clock += dt; pen.clearRect(0, 0, s.W, s.H);
      if (phase === "draw") {
        advance(Math.round(4200 * dt));
        if (prev) {
          const g = pen.createRadialGradient(prev[0], prev[1], 0, prev[0], prev[1], 6);
          g.addColorStop(0, white(0.9)); g.addColorStop(0.3, white(0.3)); g.addColorStop(1, white(0));
          pen.fillStyle = g; pen.beginPath(); pen.arc(prev[0], prev[1], 6, 0, TAU); pen.fill();
        }
        if (t >= END) { phase = "hold"; clock = 0; }
      } else if (phase === "hold") { if (clock > 5) { phase = "fade"; clock = 0; } }
      else { ctx.fillStyle = "rgba(0,0,0,0.08)"; ctx.fillRect(0, 0, s.W, s.H); if (clock > 1.6) { si = (si + 1) % sets.length; begin(); } }
    },
    still() { advance(1e6); },
  };
}

// Topographic lines over terrain that slowly shifts, an index contour every fifth.
function contours(s: Ctx): Study {
  const { ctx, f } = s;
  const cell = s.W < 700 ? 8 : 10, cols = Math.ceil(s.W / cell) + 1, rows = Math.ceil(s.H / cell) + 1;
  const v = new Float32Array(cols * rows), LV = 22;
  let t = 0, acc = 1;
  const render = () => {
    const sc = 1.6 / f.r, z = t * 0.03;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = i * cell, y = j * cell, dx = (x - f.cx) / f.r, dy = (y - f.cy) / f.r;
      v[j * cols + i] = 0.62 * noise3(x * sc * 0.55, y * sc * 0.55, z) + 0.24 * noise3(x * sc * 1.3 + 7, y * sc * 1.3, z * 1.4) + 1.1 * Math.exp(-(dx * dx + dy * dy) * 0.9);
    }
    ctx.clearRect(0, 0, s.W, s.H);
    for (let l = 0; l < LV; l++) {
      const th = -0.7 + (2.3 * (l + 0.5)) / LV, index = l % 5 === 2;
      ctx.beginPath();
      for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
        const a = v[j * cols + i], b = v[j * cols + i + 1], c = v[(j + 1) * cols + i + 1], d = v[(j + 1) * cols + i];
        const m = (a > th ? 8 : 0) | (b > th ? 4 : 0) | (c > th ? 2 : 0) | (d > th ? 1 : 0);
        if (m === 0 || m === 15) continue;
        const x = i * cell, y = j * cell;
        const T = [x + cell * ((th - a) / (b - a)), y], R = [x + cell, y + cell * ((th - b) / (c - b))], B = [x + cell * ((th - d) / (c - d)), y + cell], L = [x, y + cell * ((th - a) / (d - a))];
        const seg = (p: number[], q: number[]) => { ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); };
        switch (m) {
          case 1: case 14: seg(L, B); break; case 2: case 13: seg(B, R); break; case 3: case 12: seg(L, R); break;
          case 4: case 11: seg(T, R); break; case 6: case 9: seg(T, B); break; case 7: case 8: seg(L, T); break;
          case 5: seg(L, T); seg(B, R); break; case 10: seg(T, R); seg(L, B); break;
        }
      }
      ctx.strokeStyle = white(index ? 0.45 : 0.18); ctx.lineWidth = index ? 0.9 : 0.6; ctx.stroke();
    }
    ctx.save(); ctx.globalCompositeOperation = "destination-in";
    const g = ctx.createRadialGradient(f.cx, f.cy, f.r * 0.5, f.cx, f.cy, f.r * 1.9);
    g.addColorStop(0, "#000"); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, s.W, s.H); ctx.restore();
  };
  return { frame(dt) { t += dt; acc += dt; if (acc >= 1 / 30) { acc = 0; render(); } }, still() { render(); } };
}

// Hair-fine strokes drifting through a turning current.
function ink(s: Ctx): Study {
  const { ctx, f } = s, r = rng(7), N = s.W < 700 ? 900 : 1600;
  type P = { x: number; y: number; life: number };
  const spawn = (p: P) => { const a = r() * TAU, d = Math.sqrt(r()) * f.r * 1.1; p.x = f.cx + Math.cos(a) * d * 1.25; p.y = f.cy + Math.sin(a) * d * 0.8; p.life = 2 + r() * 6; return p; };
  const ps: P[] = Array.from({ length: N }, () => spawn({ x: 0, y: 0, life: 0 }));
  let t = 0, n = 0;
  const step = (dt: number) => {
    t += dt; n++;
    ctx.fillStyle = n % 6 === 0 ? "rgba(0,0,0,0.09)" : "rgba(0,0,0,0.012)"; ctx.fillRect(0, 0, s.W, s.H);
    const sc = 1.3 / f.r, z = t * 0.025, sp = 26 * dt * (f.r / 300);
    const paths = [new Path2D(), new Path2D(), new Path2D()];
    for (const p of ps) {
      const a = noise3(p.x * sc, p.y * sc, z) * TAU * 1.15;
      const nx = p.x + Math.cos(a) * sp, ny = p.y + Math.sin(a) * sp;
      const d = Math.hypot((nx - f.cx) / 1.25, ny - f.cy) / f.r, b = d < 0.7 ? 0 : d < 1.1 ? 1 : 2;
      paths[b].moveTo(p.x, p.y); paths[b].lineTo(nx, ny); p.x = nx; p.y = ny; p.life -= dt;
      if (p.life <= 0 || d > 1.7) spawn(p);
    }
    ctx.lineWidth = 0.6;
    [0.26, 0.14, 0.05].forEach((a, i) => { ctx.strokeStyle = white(a); ctx.stroke(paths[i]); });
  };
  return { frame(dt) { step(Math.min(dt, 1 / 30)); }, still() { for (let i = 0; i < 260; i++) step(1 / 60); } };
}

const STUDIES: Record<FieldKind, (s: Ctx) => Study> = { guilloche, harmonograph, contours, ink };

// focus: where the study centres, as fractions of the canvas (x, y) and its radius
// as a fraction of the smaller side.
export function startField(cv: HTMLCanvasElement, fx: HTMLCanvasElement, kind: FieldKind, opts: { still?: boolean; focus?: [number, number, number] } = {}) {
  const ctx = cv.getContext("2d")!, pen = fx.getContext("2d")!;
  let study: Study, raf = 0, last = 0, running = false;
  const s: Ctx = { ctx, pen, W: 0, H: 0, dpr: 1, f: { cx: 0, cy: 0, r: 0 } };
  const setup = () => {
    const host = cv.parentElement!;
    s.dpr = Math.min(2, window.devicePixelRatio || 1); s.W = host.clientWidth; s.H = host.clientHeight;
    for (const c of [cv, fx]) { c.width = Math.round(s.W * s.dpr); c.height = Math.round(s.H * s.dpr); }
    ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0); pen.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    const [fx0, fy0, fr] = opts.focus ?? [0.5, 0.42, 0.42];
    s.f = { cx: s.W * fx0, cy: s.H * fy0, r: Math.min(s.W, s.H) * fr };
    study = STUDIES[kind](s);
    if (opts.still) study.still();
  };
  const tick = (now: number) => { const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now; study.frame(dt); raf = requestAnimationFrame(tick); };
  const resume = () => { if (opts.still || running) return; running = true; last = performance.now(); raf = requestAnimationFrame(tick); };
  const pause = () => { running = false; cancelAnimationFrame(raf); };
  setup();
  let w = cv.parentElement!.clientWidth;
  const ro = new ResizeObserver(() => { const nw = cv.parentElement!.clientWidth; if (Math.abs(nw - w) > 40) { w = nw; setup(); } });
  ro.observe(cv.parentElement!);
  return { stop: () => { pause(); ro.disconnect(); }, pause, resume };
}
