// Flux against Discord, measured on the same Mac (December 3, 2026): both apps open,
// signed in and idle, every process each one started, memory as macOS counts it
// (physical footprint, what Activity Monitor shows). Two runs each: Discord 631 and
// 746 MB, Flux 151 and 155 MB; the stacks show the first run, the one kinder to
// Discord. The stacks are drawn to scale,
// one unit per megabyte, so the difference is the drawing.
import { type Callout, type Fig, type Kind, type Line, type V2, type V3, rrect, textLine } from "./geom";

type Proc = { name: string; mb: number };

export const PERF = {
  discord: {
    procs: [
      { name: "Discord Helper (Renderer)", mb: 305 },
      { name: "Discord Helper", mb: 173 },
      { name: "Discord", mb: 104 },
      { name: "Discord Helper", mb: 27 },
      { name: "Discord Helper", mb: 11 },
      { name: "Discord Helper", mb: 9.9 },
      { name: "chrome_crashpad_handler", mb: 2.9 },
    ] as Proc[],
    total: 631, // macOS's own sum: shared memory counted once
    disk: "768 MB on disk",
    cpu: "1–3% CPU at idle",
    engine: "Electron (a bundled Chromium)",
  },
  flux: {
    procs: [
      { name: "WebKit web content", mb: 67 },
      { name: "WebKit web content", mb: 33 },
      { name: "Flux", mb: 29 },
      { name: "WebKit GPU", mb: 14 },
      { name: "WebKit networking", mb: 7.6 },
    ] as Proc[],
    total: 151,
    disk: "31 MB on disk",
    cpu: "0% CPU at idle",
    engine: "Rust, with the Mac's own WebKit",
  },
};

export function figFluxPerf(): Fig {
  const lines: Line[] = [];
  const add = (pts: V2[], kind: Kind) => lines.push({ pts3: pts.map(([x, y]) => [x, y, 0] as V3), kind });
  const base = 812, W = 380;
  const callouts: Callout[] = [];
  const stack = (x: number, name: string, d: typeof PERF.discord) => {
    // Heading, then the facts under it.
    lines.push(textLine(x, 70, { s: name, size: 34, weight: 500 }));
    lines.push(textLine(x, 110, { s: d.engine, size: 19, alpha: 0.65 }));
    lines.push(textLine(x, 140, { s: `${d.procs.length} processes · ${d.disk} · ${d.cpu}`, size: 17, mono: true, alpha: 0.6 }));
    // The stack, one unit per MB, largest at the bottom.
    let y = base;
    const sorted = [...d.procs].sort((a, b) => b.mb - a.mb);
    sorted.forEach((p, i) => {
      const h = p.mb, top = y - h;
      add(i === 0 ? rrect(x, top, W, h, Math.min(6, h / 2), 3) : [[x, top], [x + W, top]], i === 0 ? "o" : "d");
      if (h >= 26) {
        lines.push(textLine(x + 16, top + Math.min(h / 2 + 8, 34), { s: p.name, size: 18 }));
        lines.push(textLine(x + W - 16, top + Math.min(h / 2 + 8, 34), { s: `${Math.round(p.mb)} MB`, size: 17, mono: true, align: "right", alpha: 0.7 }));
      }
      y = top;
    });
    // The outline of the whole stack, and its total as a dimension.
    add([[x, base], [x, y], [x + W, y], [x + W, base]], "o");
    add([[x + W + 10, y], [x + W + 44, y]], "m");
    add([[x + W + 10, base], [x + W + 44, base]], "m");
    add([[x + W + 34, y], [x + W + 34, base]], "f");
    lines.push(textLine(x + W + 52, y + (base - y) / 2 + 12, { s: `${d.total} MB`, size: 34, weight: 500 }));
    return y;
  };
  const dTop = stack(150, "Discord", PERF.discord);
  const fTop = stack(1010, "Flux", PERF.flux);
  add([[100, base], [1610, base]], "o");
  lines.push(textLine(100, 862, { s: "Memory as macOS counts it, both apps open, signed in and idle, on the same Mac. One unit = 1 MB.", size: 14, alpha: 0.5 }));
  callouts.push({ from: [150, base - 160, 0], d: [-28, 14] });
  callouts.push({ from: [1010, base - 60, 0], d: [-28, 14] });
  return { lines, proj: ([x, y]) => [x, y], callouts, frame: [0, 0, 1710, 900] };
}
