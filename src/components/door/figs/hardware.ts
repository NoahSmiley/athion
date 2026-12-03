// The rack: the stack of switch, gateway and modem in an axonometric view, an
// enlarged front view of the switch's display and first eight ports, and the
// ceiling access point in plan and elevation. Dimensions are the hardware's own, in mm.
import { type Callout, type Fig, type Kind, type Line, type V2, type V3, axo, circ, rect, rrect } from "./geom";

function rj45(x: number, y: number, w: number, h: number, up: boolean): V2[] {
  // Jack opening: a wide upper part over a narrower latch slot (flipped when up is false).
  const top = y + h * 0.22, bot = y + h * 0.78;
  return up
    ? [[x, top], [x + w * 0.3, top], [x + w * 0.3, y], [x + w * 0.7, y], [x + w * 0.7, top], [x + w, top], [x + w, y + h], [x, y + h], [x, top]]
    : [[x, y], [x + w, y], [x + w, bot], [x + w * 0.7, bot], [x + w * 0.7, y + h], [x + w * 0.3, y + h], [x + w * 0.3, bot], [x, bot], [x, y]];
}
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

export function figStack(): Fig {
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
  const proj = axo(-0.62, 0.42);
  const callouts: Callout[] = [
    { from: [UW, -UH * 0.5, -200], n: "50" }, { from: [UW, -PITCH - UH * 0.5, -160], n: "52" },
    { from: [UW, -2 * PITCH - UH * 0.5, -60], n: "54" }, { from: [200, -27, 0], n: "56", up: true },
  ];
  return { lines, proj, callouts };
}

export function figDetail(): Fig {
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
  return { lines, proj: ([x, y]) => [x, -y], callouts: [{ from: [14.75, -12, 0], n: "62", up: true }, { from: [95, -33.9, 0], n: "60" }] };
}

export function figAP(): Fig {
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
  return { lines, proj: ([x, y]) => [x, -y], callouts: [{ from: [-70, -60, 0], n: "70" }, { from: [30, 34, 0], n: "72", up: true }] };
}

