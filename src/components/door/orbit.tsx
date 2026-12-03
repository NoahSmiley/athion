"use client";

import { useEffect, useRef } from "react";

// The Volumes key art, alive: the warm comet and the cool one ride a tilted
// ring around the headline over the same night sky. Their particles are drawn
// once into an offscreen canvas; each frame only rotates that image inside a
// squashed frame (so every particle travels the ellipse) and redraws the sun,
// the flares and a few twinkling stars. "athion:unlock" spins it up.

const WARM = "255,214,160";
const COOL = "200,220,255";
const STAR = "220,230,255";
const TURN = 140; // seconds per revolution

type Flare = { a: number; r: number; len: number; col: string; ph: number };
type Twinkle = { x: number; y: number; r: number; ph: number; w: number };

function sprite(col: string): HTMLCanvasElement {
  const s = document.createElement("canvas");
  s.width = s.height = 64;
  const g = s.getContext("2d")!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, `rgba(${col},1)`);
  gr.addColorStop(0.4, `rgba(${col},0.85)`);
  gr.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return s;
}

export function Orbit() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const g = c.getContext("2d");
    if (!g) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dots = new Map<string, HTMLCanvasElement>();
    const spriteFor = (col: string) => {
      let s = dots.get(col);
      if (!s) dots.set(col, (s = sprite(col)));
      return s;
    };

    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const gauss = () => {
      let u = 0, v = 0;
      while (!u) u = rnd();
      while (!v) v = rnd();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };

    let W = 0, H = 0, dpr = 1, R = 0, squash = 0.4, k = 1;
    let tilt = -0.1;
    let sky: HTMLCanvasElement | null = null;
    let ring: HTMLCanvasElement | null = null;
    let ringScale = 1;
    let flares: Flare[] = [];
    let twinkles: Twinkle[] = [];

    const dot = (ctx: CanvasRenderingContext2D, col: string, x: number, y: number, r: number, a: number) => {
      ctx.globalAlpha = a;
      ctx.drawImage(spriteFor(col), x - r, y - r, r * 2, r * 2);
    };

    function build() {
      const box = c!.parentElement!.getBoundingClientRect();
      W = box.width;
      H = box.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      c!.width = Math.round(W * dpr);
      c!.height = Math.round(H * dpr);
      const aspect = W / H;
      if (aspect < 0.85) {
        // Portrait (phones): the ring stands upright, its long axis down the
        // screen, so the whole orbit fits inside the display.
        R = H * 0.39;
        squash = Math.min(0.92, (W * 0.88) / (2 * R));
        tilt = Math.PI / 2 + 0.07;
      } else {
        squash = Math.min(0.92, Math.max(0.34, 0.62 / aspect));
        R = Math.min(W * 0.42, H * 0.9);
        tilt = -0.1;
      }
      k = R / 900; // the key art's arcs have a radius of about 900px
      seed = 7;

      // Sky: the key art's radial navy and its faint stars.
      sky = document.createElement("canvas");
      sky.width = c!.width;
      sky.height = c!.height;
      const s = sky.getContext("2d")!;
      const bg = s.createRadialGradient(sky.width * 0.5, sky.height * 0.45, 0, sky.width * 0.5, sky.height * 0.45, Math.max(sky.width, sky.height) * 0.85);
      bg.addColorStop(0, "#1a2a4d");
      bg.addColorStop(0.5, "#111d3a");
      bg.addColorStop(1, "#080e22");
      s.fillStyle = bg;
      s.fillRect(0, 0, sky.width, sky.height);
      const n = (W * H) / 7000;
      for (let i = 0; i < n; i++) {
        dot(s, STAR, rnd() * sky.width, rnd() * sky.height, (0.5 + rnd() * 1.1) * dpr, 0.12 + rnd() * 0.32);
      }
      s.globalAlpha = 1;
      twinkles = Array.from({ length: Math.round(n / 14) }, () => ({
        x: rnd() * W,
        y: rnd() * H,
        r: 0.8 + rnd() * 1.4,
        ph: rnd() * Math.PI * 2,
        w: 0.6 + rnd() * 1.6,
      }));

      // Ring: both comets in polar space, head of the warm one at angle 0 and
      // of the cool one at pi, tails trailing behind the direction of travel.
      const pad = R * 0.16;
      const side = 2 * (R + pad) * dpr;
      ringScale = Math.min(1, 3200 / side);
      ring = document.createElement("canvas");
      ring.width = ring.height = Math.ceil(side * ringScale);
      const r = ring.getContext("2d")!;
      const u = dpr * ringScale;
      const o = ring.width / 2;
      r.globalCompositeOperation = "lighter";
      flares = [];
      const comet = (head: number, span: number, n: number, spread: number, col: string) => {
        for (let i = 0; i < n; i++) {
          const t = Math.pow(rnd(), 0.55); // dense at the head
          const a = head - span * (1 - t);
          const sp = spread * (1.6 - 1.25 * t) * k;
          const rr = R + gauss() * sp * 1.1;
          const along = gauss() * sp * 0.012;
          const x = Math.cos(a + along) * rr;
          const y = Math.sin(a + along) * rr;
          const size = (0.45 + Math.pow(rnd(), 4) * 3.2 * (0.6 + t)) * 1.25 * Math.max(k, 0.45);
          const alpha = Math.min(0.95, (0.22 + 0.7 * t) * (0.25 + rnd() * 0.8));
          dot(r, col, o + x * u, o + y * u, size * u, alpha);
          if (rnd() < 0.0035 * (0.4 + t)) flares.push({ a, r: rr, len: (10 + rnd() * 18) * Math.max(k, 0.5), col, ph: rnd() * 6.28 });
        }
      };
      comet(0, 2.5, Math.round(5600 * Math.max(k, 0.45)), 24, WARM);
      comet(Math.PI, 2.1, Math.round(4600 * Math.max(k, 0.45)), 22, COOL);
      // The rest of the orbit as a faint line of dust.
      for (let i = 0; i < 1400 * Math.max(k, 0.5); i++) {
        const a = rnd() * Math.PI * 2;
        const rr = R + gauss() * 10 * k;
        dot(r, i % 2 ? WARM : COOL, o + Math.cos(a) * rr * u, o + Math.sin(a) * rr * u, (0.4 + rnd() * 0.7) * u, 0.05 + rnd() * 0.1);
      }
      r.globalAlpha = 1;
    }

    // Ring space (angle, radius) to screen space, plus a depth cue: 1 at the
    // front of the ring, -1 at the back.
    let cx = 0, cy = 0;
    const proj = (a: number, rr = R) => {
      const x = Math.cos(a) * rr;
      const y = Math.sin(a) * rr * squash;
      return {
        x: cx + x * Math.cos(tilt) - y * Math.sin(tilt),
        y: cy + x * Math.sin(tilt) + y * Math.cos(tilt),
        depth: Math.sin(a),
      };
    };

    function flare(x: number, y: number, len: number, col: string, a: number) {
      g!.globalAlpha = 1;
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const gr = g!.createLinearGradient(x - dx * len, y - dy * len, x + dx * len, y + dy * len);
        gr.addColorStop(0, `rgba(${col},0)`);
        gr.addColorStop(0.5, `rgba(${col},${a})`);
        gr.addColorStop(1, `rgba(${col},0)`);
        g!.strokeStyle = gr;
        g!.lineWidth = 1.6 * dpr;
        g!.beginPath();
        g!.moveTo(x - dx * len, y - dy * len);
        g!.lineTo(x + dx * len, y + dy * len);
        g!.stroke();
      }
      dot(g!, col, x, y, 3 * dpr, a);
    }

    let phi = -0.55;
    let boost = 0;
    let glow = 0;
    let last = performance.now();
    let px = 0, py = 0, tx = 0, ty = 0;

    function frame(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      boost *= Math.exp(-dt * 1.3);
      glow *= Math.exp(-dt * 0.9);
      phi += dt * ((Math.PI * 2) / TURN) * (1 + 22 * boost);
      px += (tx - px) * Math.min(1, dt * 2.5);
      py += (ty - py) * Math.min(1, dt * 2.5);
      cx = W / 2 + px * 18;
      cy = H * (W / H < 0.85 ? 0.47 : 0.5) + py * 10;
      const t = now / 1000;

      g!.setTransform(1, 0, 0, 1, 0, 0);
      g!.globalCompositeOperation = "source-over";
      g!.globalAlpha = 1;
      if (sky) g!.drawImage(sky, 0, 0);
      g!.globalCompositeOperation = "lighter";
      for (const s of twinkles) {
        const a = Math.max(0, Math.sin(t * s.w * 0.6 + s.ph)) * 0.4;
        if (a > 0.02) dot(g!, STAR, s.x * dpr, s.y * dpr, s.r * dpr, a);
      }

      if (ring) {
        g!.save();
        g!.globalAlpha = Math.min(1, 1 + glow * 0.4);
        g!.translate(cx * dpr, cy * dpr);
        g!.rotate(tilt);
        g!.scale(1, squash);
        g!.rotate(phi);
        const w = ring.width / ringScale;
        g!.drawImage(ring, -w / 2, -w / 2, w, w);
        g!.restore();
      }

      for (const f of flares) {
        const p = proj(f.a + phi, f.r);
        const a = 0.22 + 0.2 * Math.sin(t * 1.3 + f.ph);
        flare(p.x * dpr, p.y * dpr, f.len * dpr, f.col, a);
      }

      // The cool comet's leading star.
      const star = proj(Math.PI + phi);
      flare(star.x * dpr, star.y * dpr, 60 * Math.max(k, 0.55) * dpr * (0.9 + 0.1 * Math.sin(t * 2.1)), "230,240,255", 1);

      // The sun: bigger and brighter at the front of the ring.
      const sun = proj(phi);
      const depth = 1 + 0.16 * sun.depth;
      const hr = 60 * Math.max(k, 0.42) * depth * dpr;
      const hx = sun.x * dpr, hy = sun.y * dpr;
      let gr = g!.createRadialGradient(hx, hy, 0, hx, hy, hr * 4.5);
      gr.addColorStop(0, `rgba(255,214,170,${0.55 + glow * 0.3})`);
      gr.addColorStop(0.4, `rgba(255,170,110,${0.18 + glow * 0.12})`);
      gr.addColorStop(1, "rgba(255,150,90,0)");
      g!.globalAlpha = 1;
      g!.fillStyle = gr;
      g!.beginPath();
      g!.arc(hx, hy, hr * 4.5, 0, 7);
      g!.fill();
      g!.globalCompositeOperation = "source-over";
      gr = g!.createRadialGradient(hx, hy, 0, hx, hy, hr);
      gr.addColorStop(0, "#fffaf2");
      gr.addColorStop(0.75, "#fff0dc");
      gr.addColorStop(1, "#ffd9a8");
      g!.fillStyle = gr;
      g!.beginPath();
      g!.arc(hx, hy, hr, 0, 7);
      g!.fill();
    }

    let raf = 0;
    let visible = true;
    const loop = (now: number) => {
      frame(now);
      raf = visible && !still ? requestAnimationFrame(loop) : 0;
    };

    let resizeTimer = 0;
    const resize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        build();
        if (!raf) frame(performance.now());
      }, 120);
    };
    build();
    frame(performance.now());
    if (!still) raf = requestAnimationFrame(loop);

    const ro = new ResizeObserver(resize);
    ro.observe(c.parentElement!);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf && !still) {
        last = performance.now();
        raf = requestAnimationFrame(loop);
      }
    });
    io.observe(c);
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      tx = e.clientX / window.innerWidth - 0.5;
      ty = e.clientY / window.innerHeight - 0.5;
    };
    const unlock = () => {
      boost = 1;
      glow = 1;
      if (still) frame(performance.now());
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("athion:unlock", unlock);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(resizeTimer);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("athion:unlock", unlock);
    };
  }, []);

  return <canvas ref={ref} className="door-orbit" aria-hidden="true" />;
}
