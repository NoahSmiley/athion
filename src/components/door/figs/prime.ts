// Prime, drawn as patent figures: signing the television in with a code from the
// phone, the two routes a film takes from the rack to the screen, and the library
// in a browser. Only the phone carries real dimensions (mm); the rest is diagram.
import { type Callout, type Fig, type Kind, type Line, type V2, type V3, arrow, bezier, circ, inside, rect, rng, rounded, rrect } from "./geom";

// Figures laid out directly in drawing units (y down).
function sheet() {
  const lines: Line[] = [];
  const add = (pts: V2[], kind: Kind, extra: Partial<Line> = {}) => lines.push({ pts3: pts.map(([x, y]) => [x, y, 0] as V3), kind, ...extra });
  return { lines, add };
}
const flat = (p: V3): V2 => [p[0], p[1]];

// Keep only the parts of a polyline that fall inside a closed outline.
function clipIn(pts: V2[], poly: V2[], step = 0.5): V2[][] {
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

// Simple stroked characters for the code, in a unit box (they spell nothing real).
const GLYPHS: V2[][][] = [
  [[[0, 0], [0, 1]], [[0.92, 0], [0, 0.58]], [[0.3, 0.4], [0.95, 1]]],
  [[[0, 0], [1, 0], [0.35, 1]]],
  [[[0, 1], [0, 0], [0.5, 0.62], [1, 0], [1, 1]]],
  [[[0.74, 1], [0.74, 0], [0, 0.68], [1, 0.68]]],
  [[[0, 1], [0, 0], [0.7, 0], [0.96, 0.13], [0.96, 0.37], [0.7, 0.5], [0, 0.5]], [[0.42, 0.5], [1, 1]]],
  [[[0, 0], [0, 1]], [[1, 0], [1, 1]], [[0, 0.5], [1, 0.5]]],
];
function glyph(add: (p: V2[], k: Kind) => void, i: number, x: number, y: number, w: number, h: number, kind: Kind) {
  for (const s of GLYPHS[i % GLYPHS.length]) add(s.map(([u, v]) => [x + u * w, y + v * h] as V2), kind);
}

// FIG. Signing the television in: the TV shows a code, the phone enters it.
export function figActivate(): Fig {
  const { lines, add } = sheet();
  // The television, front elevation, on a pedestal.
  const TW = 300, TH = 172, tc = TW / 2;
  add(rrect(0, 0, TW, TH, 2.2, 3), "o");
  add(rect(4, 4, TW - 8, TH - 8), "d");
  add([[tc - 9, TH], [tc - 9, TH + 10]], "o"); add([[tc + 9, TH], [tc + 9, TH + 10]], "o");
  add(rrect(tc - 46, TH + 10, 92, 5, 2.2, 3), "o");
  // On screen: a heading, the six-character code, and where to enter it.
  add([[tc - 42, 50], [tc + 42, 50]], "d");
  add([[tc - 62, 59], [tc + 62, 59]], "f");
  const bw = 22, gap = 6, bx0 = tc - (6 * bw + 5 * gap) / 2, by = 74, bh = 30;
  for (let i = 0; i < 6; i++) {
    const x = bx0 + i * (bw + gap);
    add(rrect(x, by, bw, bh, 2.6, 3), "d");
    glyph(add, i, x + 6, by + 7, 10, 16, "d");
  }
  add([[tc - 54, 120], [tc + 54, 120]], "f");
  add([[tc - 30, 126], [tc + 30, 126]], "f");
  // The phone beside it, entering the code: four characters in, the cursor in the fifth.
  const PW = 71.9, PH = 150, px = TW + 44, py = TH + 15 - PH, pc = px + PW / 2;
  add(rrect(px, py, PW, PH, 11.5, 8), "o");
  add(rrect(px + 2.1, py + 2.1, PW - 4.2, PH - 4.2, 9.5, 8), "d");
  add(rrect(pc - 9.8, py + 5.6, 19.6, 5.8, 2.9, 4), "d");
  add([[px + 9, py + 26], [px + 44, py + 26]], "d"); add([[px + 9, py + 31], [px + 56, py + 31]], "f");
  const ew = 8.6, eg = 1.8, ex0 = pc - (6 * ew + 5 * eg) / 2, ey = py + 44, eh = 12;
  for (let i = 0; i < 6; i++) {
    const x = ex0 + i * (ew + eg);
    add(rrect(x, ey, ew, eh, 1.6, 2), "d");
    if (i < 4) glyph(add, i, x + 2.4, ey + 3, 3.8, 6, "f");
    if (i === 4) add([[x + ew / 2, ey + 2.6], [x + ew / 2, ey + eh - 2.6]], "d");
  }
  // The keypad, and the button that sends it.
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) add(rrect(px + 7.5 + c * 20, py + 70 + r * 12, 17, 9, 2.6, 3), "f");
  add(rrect(px + 9, py + 122, PW - 18, 10, 5, 4), "d");
  add([[pc - 13, py + PH - 5.4], [pc + 13, py + PH - 5.4]], "d");
  // The code goes from the phone to the television.
  const ay = by + bh / 2;
  for (const a of arrow([px - 6, ay], [TW + 8, ay], 5)) add(a, "d");
  // Width of the phone.
  add([[px, py + PH + 3], [px, py + PH + 21]], "m"); add([[px + PW, py + PH + 3], [px + PW, py + PH + 21]], "m");
  add([[px, py + PH + 16], [px + PW, py + PH + 16]], "m", { label: "71.9", at: [pc, py + PH + 16, 0], off: [0, 13], ticks: true });
  const callouts: Callout[] = [
    { from: [18, TH, 0], n: "TV", d: [-14, 34] },
    { from: [bx0, by + bh - 4, 0], n: "code", d: [-34, 32] },
    { from: [px + PW - 4, ey + 2, 0], n: "entry", d: [14, -28] },
    { from: [px + PW, py + PH - 30, 0], n: "phone", d: [14, 26] },
  ];
  return { lines, proj: flat, callouts };
}

// FIG. Playback: the original file on the server reaches the TV directly at home,
// and through a transcoder, as a smaller stream, from away.
export function figStream(): Fig {
  const { lines, add } = sheet();
  // The original file, stored on the server below it.
  add([[44, 0], [61, 0], [68, 7], [68, 28], [44, 28], [44, 0]], "o");
  add([[61, 0], [61, 7], [68, 7]], "d");
  for (const [y, w] of [[12, 16], [16, 18], [20, 12]]) add([[48, y], [48 + w, y]], "f");
  add([[56, 28], [56, 44]], "d");
  // The server: a 2U front with drive bays, vents and a power light.
  const SX = 0, SY = 44, SW = 112, SH = 26;
  add(rrect(SX, SY, SW, SH, 1.4, 3), "o");
  add([[SX + 4, SY + 3], [SX + 4, SY + SH - 3]], "f"); add([[SX + SW - 4, SY + 3], [SX + SW - 4, SY + SH - 3]], "f");
  for (let i = 0; i < 4; i++) { add(rrect(SX + 10 + i * 15, SY + 5, 13, 7, 0.8, 2), "d"); add(rrect(SX + 10 + i * 15, SY + 14, 13, 7, 0.8, 2), "d"); }
  for (let i = 0; i < 5; i++) add([[SX + 74 + i * 4, SY + 6], [SX + 74 + i * 4, SY + 20]], "f");
  add(circ(SX + SW - 10, SY + 13, 1.2, 12), "d");
  // The television.
  const TX = 262, TY = 30, TW = 124, TH = 70, tc = TX + TW / 2;
  add(rrect(TX, TY, TW, TH, 1.6, 3), "o");
  add(rect(TX + 2.5, TY + 2.5, TW - 5, TH - 5), "d");
  for (const o of [8, 12.5, 17]) add([[TX + 5, TY + o], [TX + o, TY + 5]], "f");
  add([[tc - 6, TY + TH], [tc - 6, TY + TH + 7]], "o"); add([[tc + 6, TY + TH], [tc + 6, TY + TH + 7]], "o");
  add(rrect(tc - 26, TY + TH + 7, 52, 3.4, 1.6, 3), "o");
  // At home: the whole file, straight through, drawn as a wide pipe.
  const y1 = SY + 13, half = 2.4;
  add([[SX + SW, y1 - half], [TX - 7, y1 - half]], "d"); add([[SX + SW, y1 + half], [TX - 7, y1 + half]], "d");
  add([[TX - 7, y1 - 5], [TX - 1, y1], [TX - 7, y1 + 5]], "d");
  // The house it happens in, over the pipe.
  const hx = 187, hy = y1 - 10;
  add([[hx - 9, hy], [hx - 9, hy - 10], [hx, hy - 17], [hx + 9, hy - 10], [hx + 9, hy]], "d");
  add([[hx - 2.4, hy], [hx - 2.4, hy - 6], [hx + 2.4, hy - 6], [hx + 2.4, hy]], "f");
  // Away: the same wide pipe down to the transcoder, then a narrow one up to the TV.
  const sx = SX + 56, yd = 142, BX = 132, BY = yd - 17, BW = 74, BH = 34;
  add(rounded([[sx - half, SY + SH], [sx - half, yd + half], [BX, yd + half]], 6), "d");
  add(rounded([[sx + half, SY + SH], [sx + half, yd - half], [BX, yd - half]], 6), "d");
  add(rrect(BX, BY, BW, BH, 3, 4), "o");
  add(rect(BX + 11, BY + 8, 22, 18), "d");
  for (const a of arrow([BX + 37, yd], [BX + 49, yd], 3.5)) add(a, "f");
  add(rect(BX + 53, BY + 12, 12, 10), "d");
  const narrow = 0.9, tx = TX + 24;
  add(rounded([[BX + BW, yd - narrow], [tx + narrow, yd - narrow], [tx + narrow, TY + TH + 8]], 6), "d");
  add(rounded([[BX + BW, yd + narrow], [tx - narrow, yd + narrow], [tx - narrow, TY + TH + 8]], 6), "d");
  add([[tx - 3.4, TY + TH + 8], [tx, TY + TH + 1.5], [tx + 3.4, TY + TH + 8]], "d");
  // The wider world it travels through, over the narrow pipe.
  const gx = 239, gy = yd - 16, gr = 7;
  add(circ(gx, gy, gr, 40), "d");
  add(bezier([gx, gy - gr], [gx - 4.6, gy - 4], [gx - 4.6, gy + 4], [gx, gy + gr], 16), "f");
  add(bezier([gx, gy - gr], [gx + 4.6, gy - 4], [gx + 4.6, gy + 4], [gx, gy + gr], 16), "f");
  add([[gx - gr, gy], [gx + gr, gy]], "f");
  // The picture as mastered: brightness against signal, with the highlights kept.
  const CX = TX + TW + 16, CY = TY + 4, CW = 46, CH = 44;
  add([[CX, CY], [CX, CY + CH], [CX + CW, CY + CH]], "d");
  for (let i = 1; i < 4; i++) add([[CX + (CW * i) / 4, CY + CH], [CX + (CW * i) / 4, CY + CH + 2]], "f");
  add(Array.from({ length: 33 }, (_, k) => { const t = k / 32; return [CX + t * CW, CY + CH - CH * Math.pow(t, 2.6)] as V2; }), "o");
  add(Array.from({ length: 33 }, (_, k) => { const t = k / 32; return [CX + t * CW, CY + CH - CH * 0.42 * Math.min(1, Math.pow(t, 1.6) * 1.8)] as V2; }), "f");
  const R = rng(5);
  for (let i = 0; i < 9; i++) { const x = CX + 3 + i * 4.8, h = 4 + 14 * Math.exp(-Math.pow((i - 3) / 2.6, 2)) + R() * 3; add([[x, CY + CH], [x, CY + CH - h]], "f"); }
  const callouts: Callout[] = [
    { from: [44, 16, 0], n: "file", d: [-18, 14] },
    { from: [SX + 22, SY + SH, 0], n: "server", d: [8, 36] },
    { from: [BX + BW - 6, BY + BH, 0], n: "transcoder", d: [30, 26] },
    { from: [CX + CW * 0.6, CY + CH + 2, 0], n: "picture", d: [14, 30] },
  ];
  return { lines, proj: flat, callouts };
}

// FIG. Prime on the web: the library in a browser window, the second row of
// posters running past the edge.
export function figWeb(): Fig {
  const { lines, add } = sheet();
  const W = 320, H = 200;
  const win = rrect(0, 0, W, H, 6, 6);
  add(win, "o");
  add([[0, 20], [W, 20]], "d");
  for (const x of [11, 21, 31]) add(circ(x, 10, 2.8, 20), "d");
  add([[50, 7], [47, 10], [50, 13]], "f"); add([[58, 7], [61, 10], [58, 13]], "f");
  add(rrect(104, 5, 112, 10, 5, 4), "d");
  add([[120, 10], [168, 10]], "f");
  add(rrect(110, 8.2, 3.6, 3.2, 0.6, 2), "f"); add([[110.6, 8.2], [110.6, 7], [111.8, 6], [113, 7], [113, 8.2]], "f");
  // The site's own bar: a mark, three sections, the account.
  add([[14, 30], [32, 30]], "d");
  for (const [a, b] of [[48, 62], [70, 86], [94, 104]]) add([[a, 30], [b, 30]], "f");
  add(circ(W - 18, 30, 3.4, 20), "f");
  // The banner: a title, a line, the play button, and a landscape in the picture.
  const bx = 14, by = 40, bw = W - 28, bh = 70;
  add(rrect(bx, by, bw, bh, 3, 4), "d");
  const land: V2[] = bezier([bx + 120, by + bh - 18], [bx + 170, by + 18], [bx + 200, by + 58], [bx + 236, by + 30], 40);
  const land2: V2[] = bezier([bx + 236, by + 30], [bx + 256, by + 14], [bx + 276, by + 34], [bx + bw, by + 26], 24);
  add([...land, ...land2.slice(1)], "f");
  add(circ(bx + 214, by + 20, 6, 32), "f");
  add([[bx + 120, by + bh - 18], [bx + bw, by + bh - 18]], "f");
  add([[bx + 12, by + 30], [bx + 70, by + 30]], "o");
  add([[bx + 12, by + 38], [bx + 92, by + 38]], "f"); add([[bx + 12, by + 43], [bx + 78, by + 43]], "f");
  add(rrect(bx + 12, by + 51, 30, 9, 4.5, 4), "d");
  add([[bx + 18.5, by + 53.4], [bx + 22.5, by + 55.5], [bx + 18.5, by + 57.6], [bx + 18.5, by + 53.4]], "f");
  // Rows of 2:3 posters; the second runs past the bottom of the window.
  const R = rng(3), pw = 30, ph = 45, pg = 8;
  const rows = [124, 188];
  for (const ry of rows) {
    add([[14, ry - 5], [54, ry - 5]], "d");
    for (let i = 0; i < 9; i++) {
      const x = 14 + i * (pw + pg);
      for (const run of clipIn(rrect(x, ry, pw, ph, 1.6, 2), win)) add(run, "d");
      const kind = R();
      if (kind < 0.33) for (const run of clipIn([[x + 4, ry + ph - 12], [x + pw - 4, ry + ph - 12]], win)) add(run, "f");
      else if (kind < 0.6) for (const run of clipIn(circ(x + pw / 2, ry + 15, 5, 20), win)) add(run, "f");
      else for (const o of [7, 11]) for (const run of clipIn([[x + 2.5, ry + o], [x + o, ry + 2.5]], win)) add(run, "f");
    }
  }
  const callouts: Callout[] = [
    { from: [W - 12, H, 0], n: "window", d: [14, 26] },
    { from: [bx, by + 18, 0], n: "banner", d: [-14, 18] },
    { from: [W - 2, 150, 0], n: "posters", d: [14, 18] },
    { from: [190, H, 0], n: "row", d: [22, 30] },
  ];
  return { lines, proj: flat, callouts };
}
