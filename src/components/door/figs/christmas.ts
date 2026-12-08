// The Christmas list's figure: a wrapped present seen from above and to the right,
// its lid overhanging the box, a ribbon crossing both ways under a two-loop bow, and
// a gift tag hung from the ribbon. Hatching shades the right-hand faces.
import { type Callout, type Fig, type Kind, type Line, type V2, type V3, axo, bezier, circ, clipOut, textLine } from "./geom";

export function figPresent(): Fig {
  const P = axo(-0.5, 0.62);
  const lines: Line[] = [];
  const out = (pts: V3[], kind: Kind, extra: Partial<Line> = {}) =>
    lines.push({ pts3: pts.map((p) => { const [x, y] = P(p); return [x, y, 0] as V3; }), kind, ...extra });
  const seg = (a: V3, b: V3, kind: Kind) => out([a, b], kind);

  // Box W across, D deep, H tall; the lid is LH deep with an overhang of O all round.
  const W = 128, D = 96, H = 76, LH = 18, O = 4, LT = H + 2, LB = H - LH;
  const b = 9; // half the ribbon's width
  const mx = W / 2, mz = -D / 2;

  // The body below the lid: the front and right faces' outlines.
  seg([0, 0, 0], [W, 0, 0], "o");
  seg([W, 0, 0], [W, 0, -D], "o");
  seg([0, 0, 0], [0, LB, 0], "o");
  seg([W, 0, 0], [W, LB, 0], "o");
  seg([W, 0, -D], [W, LB, -D], "o");

  // The lid: top face, front and right skirts.
  const x0 = -O, x1 = W + O, z0 = O, z1 = -D - O;
  out([[x0, LT, z0], [x1, LT, z0], [x1, LT, z1], [x0, LT, z1], [x0, LT, z0]], "o");
  out([[x0, LT, z0], [x0, LB, z0], [x1, LB, z0], [x1, LB, z1], [x1, LT, z1]], "o");
  seg([x1, LT, z0], [x1, LB, z0], "o");

  // The ribbon: one band runs front to back over the top and down the front, the
  // other left to right over the top and down the right side.
  // The bands on the lid's top are drawn after the bow, which hides them where it lies.
  const top: [V3, V3][] = [];
  for (const s of [-1, 1]) {
    const x = mx + s * b, z = mz + s * b;
    top.push([[x, LT, z1], [x, LT, z0]]);
    seg([x, LT, z0], [x, LB, z0], "d");
    seg([x, LB - 0.01, 0], [x, 0, 0], "d");
    top.push([[x0, LT, z], [x1, LT, z]]);
    seg([x1, LT, z], [x1, LB, z], "d");
    seg([W, LB - 0.01, z], [W, 0, z], "d");
  }

  // Hatching on the right faces, stopping at the ribbon.
  const hatch = (zA: number, zB: number, yA: number, yB: number, x: number, n: number) => {
    for (let k = 1; k < n; k++) {
      const z = zA + ((zB - zA) * k) / n;
      if (Math.abs(z - mz) < b + 1.5) continue;
      seg([x, yA, z], [x, yB, z], "f");
    }
  };
  hatch(0, -D, 2, LB - 2, W, 22);
  hatch(z0, z1, LB + 2, LT - 2, x1, 24);

  // The bow: two loops and two tails from a knot at the crossing, in its own frame
  // (u along the box's width, v up, w toward the front).
  const C: V3 = [mx, LT, mz];
  const at = (u: number, v: number, w: number): V3 => [C[0] + u, C[1] + v, C[2] + w];
  const masks: V2[][] = [];
  const loop = (s: number) => {
    const a = bezier([0, 4], [s * 18, 30], [s * 52, 34], [s * 46, 12], 28);
    const c = bezier([s * 46, 12], [s * 40, -2], [s * 14, 2], [0, 4], 28);
    const pts = [...a, ...c.slice(1)].map(([u, v]) => at(u, v, -s * 6 * Math.sin((Math.abs(u) / 46) * Math.PI)));
    out(pts, "o");
    masks.push(pts.map(P));
    // The loop's inner fold.
    out(bezier([s * 8, 8], [s * 18, 20], [s * 34, 22], [s * 38, 14], 18).map(([u, v]) => at(u, v, 0)), "f");
  };
  loop(-1);
  loop(1);
  const knot = circ(0, 0, 7, 28).map(([u, v]) => at(u, 6 + v, 0));
  out(knot, "o");
  masks.push(knot.map(P));
  // Tails lying on the lid, ending in a forked cut.
  const tail = (s: number) => {
    const end: V2 = [s * 36, 40];
    const path = bezier([s * 3, 6], [s * 10, 20], [s * 18, 34], end, 22);
    out(path.map(([u, w]) => at(u, 0.4, w)), "o");
    const path2 = bezier([s * 8, 4], [s * 18, 14], [s * 28, 24], [end[0] + s * 10, end[1] - 8], 22);
    out(path2.map(([u, w]) => at(u, 0.4, w)), "o");
    const mid: V2 = [end[0] + s * 1, end[1] - 8];
    const cut = [at(end[0], 0.4, end[1]), at(mid[0], 0.4, mid[1]), at(end[0] + s * 10, 0.4, end[1] - 8)];
    out(cut, "o");
    masks.push([...path.map(([u, w]) => at(u, 0.4, w)), ...cut.slice(1), ...path2.slice().reverse().map(([u, w]) => at(u, 0.4, w))].map(P));
  };
  tail(-1);
  tail(1);
  for (const [a, c] of top) for (const run of clipOut([P(a), P(c)], masks)) lines.push({ pts3: run.map(([x, y]) => [x, y, 0] as V3), kind: "d" });

  // The tag: a string from the ribbon at the lid's lower edge to a tag hanging on the front.
  const sx = mx + b, sy = LB;
  const tx = mx + 30, ty = LB - 34;
  out(bezier([sx, sy], [sx + 8, sy - 12], [tx - 6, ty + 18], [tx, ty + 8], 20).map(([x, y]) => [x, y, 0.6] as V3), "f");
  const tag: V2[] = [[tx - 6, ty + 8], [tx + 6, ty + 8], [tx + 12, ty + 2], [tx + 12, ty - 22], [tx - 12, ty - 22], [tx - 12, ty + 2], [tx - 6, ty + 8]];
  out(tag.map(([x, y]) => [x, y, 0.8] as V3), "o");
  out(circ(tx, ty + 3.5, 1.6, 14).map(([x, y]) => [x, y, 0.8] as V3), "d");
  const tp = P([tx, ty - 11, 0.8]);
  lines.push(textLine(tp[0], tp[1] + 2.5, { s: "NOAH", size: 6, align: "center", mono: true, weight: 500 }));

  // Dimension: the box's width along its front.
  const d0 = P([0, 0, 22]), d1 = P([W, 0, 22]);
  seg([0, 0, 6], [0, 0, 28], "m");
  seg([W, 0, 6], [W, 0, 28], "m");
  lines.push({ pts3: [[d0[0], d0[1], 0], [d1[0], d1[1], 0]], kind: "m", ticks: true, label: "128", at: [(d0[0] + d1[0]) / 2, (d0[1] + d1[1]) / 2, 0], off: [-6, 14] });

  const pt = (p: V3): V3 => { const [x, y] = P(p); return [x, y, 0]; };
  const callouts: Callout[] = [
    { from: pt(at(-40, 22, 0)), n: "bow", d: [-34, -26] },
    { from: pt([x1, LT - 8, z1 + 16]), n: "lid", d: [30, -22] },
    { from: pt([W, LB - 30, -D + 14]), n: "box", d: [34, 18] },
    { from: pt([tx + 12, ty - 14, 0.8]), n: "tag", d: [34, 26] },
  ];
  return { lines, proj: ([x, y]) => [x, y], callouts };
}
