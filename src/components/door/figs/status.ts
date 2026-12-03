// The status page's figure, drawn from the live checks: the server on the rack
// wired to each public service. A service that answers gets a solid line and an
// arrow; one that does not gets a broken line and is struck through.
import { type Callout, type Fig, type Kind, type Line, type V2, type V3, arrow, circ, rect, rrect } from "./geom";

export type ServiceGlyph = "web" | "tv" | "block";

function sheet() {
  const lines: Line[] = [];
  const add = (pts: V2[], kind: Kind) => lines.push({ pts3: pts.map(([x, y]) => [x, y, 0] as V3), kind });
  return { lines, add };
}

export function figStatus(services: { glyph: ServiceGlyph; up: boolean }[]): Fig {
  const { lines, add } = sheet();
  // The server: a 2U face with drive bays and vents, standing on the left.
  const SX = 0, SY = 0, SW = 150, SH = 62;
  add(rrect(SX, SY, SW, SH, 2, 2), "o");
  for (let i = 0; i < 4; i++) add(rect(SX + 10 + i * 22, SY + 12, 18, 14), "d");
  for (let i = 0; i < 4; i++) add(rect(SX + 10 + i * 22, SY + 34, 18, 14), "d");
  for (let i = 0; i < 9; i++) add([[SX + 108 + i * 3.4, SY + 14], [SX + 108 + i * 3.4, SY + 46]], "f");
  add(circ(SX + 140, SY + 14, 1.6, 12), "d");
  const port: V2 = [SX + SW, SY + SH / 2];
  // The services, stacked on the right, each joined to the server.
  const EX = 300, gap = 92, top = SY + SH / 2 - ((services.length - 1) * gap) / 2;
  const callouts: Callout[] = [];
  services.forEach((s, i) => {
    const cy = top + i * gap, x = EX, w = 96, h = 62, y = cy - h / 2;
    if (s.glyph === "web") {
      add(rrect(x, y, w, h, 4, 3), "o");
      add([[x, y + 13], [x + w, y + 13]], "d");
      for (const k of [0, 1, 2]) add(circ(x + 8 + k * 6, y + 6.5, 1.6, 10), "d");
      add(rrect(x + 30, y + 3.5, 50, 6, 3, 2), "f");
      for (const k of [0, 1, 2]) add([[x + 10, y + 24 + k * 9], [x + 10 + [62, 44, 54][k], y + 24 + k * 9]], "f");
    } else if (s.glyph === "tv") {
      add(rrect(x, y, w, h - 10, 2, 2), "o");
      add(rect(x + 4, y + 4, w - 8, h - 18), "d");
      add([[x + w / 2 - 4, y + h - 10], [x + w / 2 - 4, y + h - 4]], "d");
      add([[x + w / 2 + 4, y + h - 10], [x + w / 2 + 4, y + h - 4]], "d");
      add([[x + w / 2 - 20, y + h - 4], [x + w / 2 + 20, y + h - 4]], "o");
      for (const k of [0, 1, 2, 3]) add(rect(x + 12 + k * 19, y + 20, 13, 19), "f");
    } else {
      // A block in a light isometric view.
      const c: V2 = [x + w / 2, cy], a = 30, b = 17;
      add([[c[0], c[1] - b - 14], [c[0] + a, c[1] - 14], [c[0], c[1] + b - 14], [c[0] - a, c[1] - 14], [c[0], c[1] - b - 14]], "o");
      add([[c[0] - a, c[1] - 14], [c[0] - a, c[1] + 22], [c[0], c[1] + b + 22], [c[0] + a, c[1] + 22], [c[0] + a, c[1] - 14]], "o");
      add([[c[0], c[1] + b - 14], [c[0], c[1] + b + 22]], "o");
      add([[c[0] - a + 8, c[1] - 2], [c[0] - 8, c[1] + 8]], "f");
      add([[c[0] + 8, c[1] + 8], [c[0] + a - 8, c[1] - 2]], "f");
    }
    // The wire: out of the server's port, across, and into the service.
    const mid = (port[0] + x) / 2, end: V2 = [x - 6, cy];
    const wire: V2[] = [port, [mid - 8, port[1]], [mid, port[1] + Math.sign(cy - port[1]) * 8], [mid, cy - Math.sign(cy - port[1]) * 8], [mid + 8, cy], end];
    const run: V2[] = cy === port[1] ? [port, end] : wire;
    if (s.up) { add(run, "d"); for (const p of arrow(run[run.length - 2], end, 6)) add(p, "d"); }
    else {
      add(run, "c");
      add([[x - 6, y - 6], [x + w + 6, y + h + 6]], "o");
      add([[x + w + 6, y - 6], [x - 6, y + h + 6]], "o");
    }
    callouts.push({ from: [x + 12, y, 0], d: [-8, -13] });
  });
  callouts.push({ from: [SX + 40, SY + SH, 0], d: [-14, 30] });
  return { lines, proj: ([x, y]) => [x, y], callouts };
}
