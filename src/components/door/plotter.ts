// Patent-style drawings, plotted live by a pen. On the landing the figures loop:
// each is drawn, held, faded, and the next begins. Elsewhere a figure is drawn once
// when it comes into view and then stays. Figures live in figs/; this file is the pen.
//
// Framework-free: startPlotter(canvas, pen, opts) draws into two stacked canvases
// sized to their parent and returns controls.

import { type Fig, type Kind, type Text, type V2, TAU } from "./figs/geom";
import { figAP, figDetail, figStack } from "./figs/hardware";
import { figBook, figPhone, figTV, figVoice } from "./figs/products";

type Seg = {
  pts: V2[]; cum: number[]; len: number; start: number; kind: Kind; ticks?: boolean;
  label?: string; lp?: V2; small?: boolean; ref?: boolean; align?: CanvasTextAlign;
  hidden?: boolean; text?: Text; tp?: V2; tpx?: number;
};

export const FIGS: (() => Fig)[] = [figPhone, figBook, figTV, figVoice, figStack, figDetail, figAP];
const STYLE: Record<Kind, [number, number]> = { o: [0.85, 1], d: [0.55, 0.75], f: [0.4, 0.6], m: [0.38, 0.6], c: [0.3, 0.6] };
const white = (a: number) => `rgba(255,255,255,${a})`;
// Seconds: the pen's run, the finished figure's hold, the fade, and the quicker fade when asked for the next one.
const PLOT = 6.5, HOLD = 4.5, FADE = 0.9, SKIP = 0.28;

export type Plotter = {
  stop: () => void;
  next: () => void;
  start: () => void; // begin plotting (when created with play: false)
  replay: () => void; // draw the current figure again from nothing
  hit: (x: number, y: number) => boolean;
};

export type PlotOptions = {
  figs?: (() => Fig)[]; // default: the landing's sequence
  numbers?: number[]; // the FIG number shown for each figure (default 1, 2, 3...)
  only?: number; // keep to one figure of the list
  still?: boolean; // finished drawings only (reduced motion)
  fill?: boolean; // use the whole canvas instead of the landing's layout
  loop?: boolean; // hold, fade and move on (default); false = draw once and stay
  play?: boolean; // start at once (default); false = wait for start()
  bare?: boolean; // no dimensions, numerals or FIG label: for small tiles
  label?: boolean; // the FIG label under the drawing (default true)
  pad?: number; // breathing room around the drawing, in px (default 40)
  seconds?: number; // how long the pen takes (default 6.5)
};

export function startPlotter(cv: HTMLCanvasElement, fx: HTMLCanvasElement, opts: PlotOptions = {}): Plotter {
  const ctx = cv.getContext("2d")!, pen = fx.getContext("2d")!;
  const css = getComputedStyle(document.documentElement);
  const mono = css.getPropertyValue("--font-mono").trim() || "ui-monospace, Menlo, monospace";
  const sans = css.getPropertyValue("--font-sans").trim() || '"OpenAI Sans", system-ui, sans-serif';
  const figs = opts.figs ?? FIGS, loop = opts.loop ?? true, bare = !!opts.bare, showLabel = !bare && (opts.label ?? true);
  let W = 0, H = 0, fi = opts.only ?? 0, prog = 0, phase: "plot" | "hold" | "fade" | "idle" = opts.play === false ? "idle" : "plot", clock = 0, raf = 0, last = 0;
  let fade = FADE;
  let clip: number[] | null = null;
  let plan: { segs: Seg[]; total: number; speed: number; fig: string; figAt: V2; box: number[] } = { segs: [], total: 1, speed: 1, fig: "", figAt: [0, 0], box: [0, 0, 0, 0] };

  function size() {
    const host = cv.parentElement!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = host.clientWidth; H = host.clientHeight;
    for (const c of [cv, fx]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); pen.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  // Where a drawing sits: the right half on wide screens, the lower half on tall ones.
  function frame() {
    if (opts.fill) return { x: 0, y: 0, w: W, h: H - (showLabel ? 22 : 0), portrait: true };
    if (W / H <= 0.75) return { x: W * 0.07, y: H * 0.44, w: W * 0.86, h: H * 0.42, portrait: true };
    const x = Math.max(W * 0.44, 520);
    return { x, y: H * 0.14, w: Math.min(W * 0.94, W - 24) - x, h: H * 0.72, portrait: false };
  }
  function build() {
    const f = figs[fi](), num = opts.numbers?.[fi] ?? fi + 1, fig = `FIG. ${num}`;
    if (bare) { f.lines = f.lines.filter((l) => l.kind !== "m"); f.callouts = []; }
    const raw = f.lines.map((l) => l.pts3.map(f.proj));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    clip = null;
    if (f.frame) [x0, y0, x1, y1] = f.frame;
    else for (const pts of raw) for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const b = frame(), pad = opts.pad ?? Math.round(Math.min(40, Math.max(18, Math.min(b.w, b.h) * 0.07))), s = Math.min((b.w - pad * 2) / (x1 - x0), (b.h - pad * 2) / (y1 - y0));
    const ox = b.x + (b.w - (x1 - x0) * s) / 2 - x0 * s, oy = b.y + (b.h - (y1 - y0) * s) / 2 - y0 * s;
    const T = ([x, y]: V2): V2 => [ox + x * s, oy + y * s];
    const segs: Seg[] = [];
    let total = 0;
    const measure = (pts: V2[]) => { let len = 0; const cum = [0]; for (let k = 1; k < pts.length; k++) { len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); cum.push(len); } return { len, cum }; };
    f.lines.forEach((l, i) => {
      const pts = raw[i].map(T), { len, cum } = measure(pts);
      const seg: Seg = { pts, cum, len, start: total, kind: l.kind, ticks: l.ticks, hidden: l.hidden };
      if (l.text && l.at) {
        const px = l.text.size * s;
        if (bare && px < 6) { seg.hidden = true; } else { seg.text = l.text; seg.tp = T(f.proj(l.at)); seg.tpx = px; }
      }
      if (l.label && l.at && l.off) { const p = T(f.proj(l.at)); seg.label = l.label; seg.lp = [p[0] + l.off[0], p[1] + l.off[1]]; seg.small = l.small; }
      segs.push(seg); total += len + 6;
    });
    // Reference numerals on curved leaders, drawn last, numbered from the figure's own
    // number (FIG. 3 gets 30, 32, 34...) in the order the figure lists them.
    f.callouts.forEach((c, ci) => {
      const a = T(f.proj(c.from)), [dx, dy] = c.d ?? (c.up ? [18, -42] : [46, 20]);
      const e: V2 = [a[0] + dx, a[1] + dy], m: V2 = [a[0] + dx * 0.15, a[1] + dy * 0.85];
      const pts: V2[] = [];
      for (let k = 0; k <= 16; k++) { const t = k / 16, u = 1 - t; pts.push([u * u * a[0] + 2 * u * t * m[0] + t * t * e[0], u * u * a[1] + 2 * u * t * m[1] + t * t * e[1]]); }
      const { len, cum } = measure(pts);
      const lp: V2 = dx < 0 ? [e[0] - 10, e[1] + 4] : Math.abs(dx) < Math.abs(dy) * 0.6 && dy < 0 ? [e[0], e[1] - 9] : [e[0] + 10, e[1] + 4];
      segs.push({ pts, cum, len, start: total, kind: "m", label: String(num * 10 + ci * 2), lp, ref: true, align: dx < 0 ? "right" : "left" });
      total += len + 6;
    });
    if (f.frame) clip = [ox + x0 * s, oy + y0 * s, (x1 - x0) * s, (y1 - y0) * s];
    const box = [ox + x0 * s - 28, oy + y0 * s - 28, ox + x1 * s + 56, oy + y1 * s + 28];
    plan = { segs, total, speed: total / (opts.seconds ?? PLOT), fig, box, figAt: b.portrait ? [b.x + pad, b.y + b.h + 4] : [b.x + pad, b.y + b.h - 8] };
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
    if (phase === "idle") return;
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    let tip: V2 | null = null;
    let clipped = false;
    for (const seg of plan.segs) {
      if (seg.start > prog) break;
      // Lines and text stay inside the frame; the numerals' leaders may leave it.
      if (clip && !seg.ref && !clipped) { ctx.save(); ctx.beginPath(); ctx.rect(clip[0], clip[1], clip[2], clip[3]); ctx.clip(); clipped = true; }
      if (clip && seg.ref && clipped) { ctx.restore(); clipped = false; }
      const [a, w] = STYLE[seg.kind];
      const upto = Math.min(seg.len, prog - seg.start);
      if (seg.text && seg.tp && seg.tpx) {
        // Typed in: clip the text to the share of its run the pen has covered.
        const t = seg.text, k = seg.len ? upto / seg.len : 1;
        ctx.save();
        ctx.font = `${t.weight ?? 400} ${seg.tpx}px ${t.mono ? mono : sans}`;
        ctx.textAlign = t.align ?? "left"; ctx.textBaseline = "alphabetic";
        const tw = ctx.measureText(t.s).width, x0 = t.align === "center" ? seg.tp[0] - tw / 2 : t.align === "right" ? seg.tp[0] - tw : seg.tp[0];
        ctx.beginPath(); ctx.rect(x0 - 2, seg.tp[1] - seg.tpx * 1.2, (tw + 4) * k, seg.tpx * 1.6); ctx.clip();
        ctx.fillStyle = white((t.alpha ?? 0.82) * alpha);
        ctx.fillText(t.s, seg.tp[0], seg.tp[1]);
        ctx.restore();
        if (upto < seg.len) tip = [x0 + tw * k, seg.tp[1] - seg.tpx * 0.35];
        continue;
      }
      if (seg.hidden) continue;
      ctx.strokeStyle = white(a * alpha); ctx.lineWidth = w;
      ctx.setLineDash(seg.kind === "c" ? [14, 4, 2, 4] : []);
      const end = partial(seg, upto);
      ctx.setLineDash([]);
      if (upto < seg.len) { tip = end; continue; }
      if (seg.ticks) for (const p of [seg.pts[0], seg.pts[seg.pts.length - 1]]) { ctx.beginPath(); ctx.moveTo(p[0] - 3.5, p[1] + 3.5); ctx.lineTo(p[0] + 3.5, p[1] - 3.5); ctx.stroke(); }
      if (seg.label && seg.lp) {
        const k = Math.min(1, (prog - seg.start - seg.len) / (plan.speed * 0.25));
        ctx.fillStyle = white((seg.ref ? 0.75 : seg.small ? 0.45 : 0.6) * k * alpha);
        ctx.font = `${seg.ref ? 12 : seg.small ? 9 : 10.5}px ${mono}`;
        ctx.textAlign = seg.ref ? seg.align ?? "left" : "center"; ctx.textBaseline = "middle";
        ctx.fillText(seg.label, seg.lp[0], seg.lp[1]);
      }
    }
    if (clipped) ctx.restore();
    if (prog >= plan.total && showLabel) {
      ctx.fillStyle = white(0.5 * alpha); ctx.font = `11px ${mono}`; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
      ctx.fillText(plan.fig.split("").join(" "), plan.figAt[0], plan.figAt[1]);
    }
    if (tip) {
      const g = pen.createRadialGradient(tip[0], tip[1], 0, tip[0], tip[1], 7);
      g.addColorStop(0, white(0.9)); g.addColorStop(0.25, white(0.35)); g.addColorStop(1, white(0));
      pen.fillStyle = g; pen.beginPath(); pen.arc(tip[0], tip[1], 7, 0, TAU); pen.fill();
    }
  }
  function advance() { fi = opts.only ?? (fi + 1) % figs.length; build(); }
  function tick(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now; clock += dt;
    if (phase === "plot") { prog = Math.min(plan.total, prog + plan.speed * dt); render(1); if (prog >= plan.total) { phase = "hold"; clock = 0; } }
    else if (phase === "hold") {
      prog = Math.min(plan.total * 1.04, prog + plan.speed * dt); render(1);
      if (!loop && prog >= plan.total * 1.04) { raf = 0; return; } // drawn once; it stays
      if (loop && clock > HOLD) { phase = "fade"; clock = 0; fade = FADE; }
    }
    else if (phase === "fade") { const a = Math.max(0, 1 - clock / fade); render(a); if (a <= 0) { advance(); prog = 0; phase = "plot"; } }
    raf = requestAnimationFrame(tick);
  }
  const run = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  size(); build();
  if (opts.still) { prog = plan.total * 1.04; phase = "hold"; render(1); }
  else if (phase === "plot") run();
  // Keep the drawing's progress across a resize; the geometry is rebuilt to fit.
  const ro = new ResizeObserver(() => { const frac = prog / plan.total; size(); build(); prog = frac * plan.total; render(phase === "fade" ? 0 : 1); });
  const finish = () => { prog = plan.total * 1.04; phase = "hold"; render(1); };
  ro.observe(cv.parentElement!);
  return {
    stop: () => { cancelAnimationFrame(raf); raf = 0; ro.disconnect(); },
    // The next figure: a quick fade from wherever the pen is (or a straight swap when still).
    next: () => {
      if (opts.still) { advance(); finish(); return; }
      if (phase !== "fade") { phase = "fade"; clock = 0; }
      else clock = (clock / fade) * SKIP;
      fade = SKIP; run();
    },
    start: () => { if (opts.still) return finish(); if (phase === "idle") { phase = "plot"; prog = 0; run(); } },
    replay: () => { if (opts.still || phase === "idle") return; phase = "plot"; prog = 0; clock = 0; run(); },
    hit: (x, y) => { const [a, b, c, d] = plan.box; return x >= a && x <= c && y >= b && y <= d; },
  };
}
