// Prime's feature rows as product shots drawn in line, the way openai.com/codex
// composes real UI: a main screen bleeding off the frame and, in front of it,
// the panel that shows the feature, with real strings from the apps.
//   - Pairing screen: ~/projects/Prime/Prime/App/OnboardingViewController.swift
//   - athion.me/activate: src/app/(main)/activate/page.tsx (mobile, inside the member shell)
//   - Player Quality panel: ~/projects/Prime/Prime/Player/QualityPanels.swift (+ the chips in
//     LiveTVPlayerViewController+Chrome.swift)
//   - prime.athion.me home: ~/projects/athion-prime-web/src/components/views/HomeView.tsx
// All flat figures in their own units, y down; frame = the visible 16:9 window.
import { type Callout, type Fig, type Kind, type Line, type Text, type V2, type V3, arc, circ, clipOut, rect, rng, rrect, textLine } from "./geom";

// 1.9 : 1, the shape of a feature sheet once the pen's margin is taken off, so the
// drawing fills it; a faint plate marks the edge the screens run off.
const FW = 1710, FH = 900;
const FRAME: [number, number, number, number] = [0, 0, FW, FH];
const plate = (add: (pts: V2[], kind: Kind) => void) => add(rrect(1, 1, FW - 2, FH - 2, 14, 6), "f");

// The Athion mark's path (src/components/brand/mark.tsx) as points, in its 56 x 35 grid.
const MARK: V2[] = [[1.02, 34.8], [4.79, 6.85], ...arc(10.34, 7.59, 5.6, 3.27, 5.705, 10).slice(1), [32.47, 31.16], [33.3, 32.6], [34.6, 33.3], [36.8, 33.5], [55.4, 33.5]];

function sheet() {
  const lines: Line[] = [];
  const add = (pts: V2[], kind: Kind) => lines.push({ pts3: pts.map(([x, y]) => [x, y, 0] as V3), kind });
  // Lines behind a front panel: only the runs outside the masks are drawn.
  const behind = (pts: V2[], kind: Kind, masks: V2[][]) => { for (const r of clipOut(pts, masks, 2)) add(r, kind); };
  const text = (x: number, y: number, s: string, size: number, o: Omit<Text, "s" | "size"> = {}) => lines.push(textLine(x, y, { s, size, ...o }));
  return { lines, add, behind, text };
}

// An open rounded outline (top corners only) for things that run off the bottom of the frame.
function topRounded(x: number, y: number, w: number, h: number, r: number, n = 8): V2[] {
  return [[x, y + h], ...arc(x + r, y + r, r, Math.PI, Math.PI * 1.5, n), ...arc(x + w - r, y + r, r, Math.PI * 1.5, Math.PI * 2, n), [x + w, y + h]];
}

// FIG. "Sign in with a code": the TV's pairing screen, and in front of it the phone
// on athion.me/activate with the same code going in.
export function figUiActivate(): Fig {
  const { lines, add, behind, text } = sheet();
  plate(add);
  // The phone first, so the TV behind it can be cut by its outline. 1.6 units per point.
  const pk = 1.6, px0 = 985, py0 = 150, pw = 402 * pk;
  const P = (x: number, y: number): V2 => [px0 + x * pk, py0 + y * pk];
  const phone: V2[] = [...topRounded(px0 - 14, py0 - 14, pw + 28, 900, 78), [px0 - 14, py0 + 900]];
  // The TV: 1920 x 1080 laid out at 0.755, bleeding off the top and left.
  const k = 0.755, tx0 = -150, ty0 = -120;
  const T = (x: number, y: number): V2 => [tx0 + x * k, ty0 + y * k];
  const tv = rrect(tx0 - 18, ty0 - 18, 1920 * k + 36, 1080 * k + 36, 10, 4);
  behind(tv, "o", [phone]);
  behind(rrect(tx0, ty0, 1920 * k, 1080 * k, 4, 3), "d", [phone]);
  // Wordmark, QR card, code cells, status and hint, as the tvOS screen lays them out.
  const [wx, wy] = T(960, 236);
  text(wx, wy, "P R I M E.", 30 * k, { align: "center", weight: 600, alpha: 0.95 });
  const [qx, qy] = T(770, 300), qs = 380 * k;
  add(rrect(qx, qy, qs, qs, 22 * k, 5), "o");
  const m = (qs - 2 * 24 * k) / 25, q0x = qx + 24 * k, q0y = qy + 24 * k, R = rng(41);
  const finder = (cx: number, cy: number) => {
    add(rect(q0x + cx * m, q0y + cy * m, 7 * m, 7 * m), "d");
    add(rect(q0x + (cx + 1) * m, q0y + (cy + 1) * m, 5 * m, 5 * m), "f");
    add(rect(q0x + (cx + 2) * m, q0y + (cy + 2) * m, 3 * m, 3 * m), "d");
    for (let j = 1; j < 3; j++) add([[q0x + (cx + 2) * m, q0y + (cy + 2 + j) * m], [q0x + (cx + 5) * m, q0y + (cy + 2 + j) * m]], "f");
  };
  finder(0, 0); finder(18, 0); finder(0, 18);
  for (let r = 0; r < 25; r++) for (let c = 0; c < 25; c++) {
    if ((r < 8 && c < 8) || (r < 8 && c > 16) || (r > 16 && c < 8)) continue;
    if (R() < 0.43) add(rect(q0x + c * m + 0.8, q0y + r * m + 0.8, m - 1.6, m - 1.6), "f");
  }
  const code = "K7M4RH";
  for (let i = 0; i < 6; i++) {
    const [cx, cy] = T(761 + i * 68, 720);
    add(rrect(cx, cy, 58 * k, 76 * k, 12 * k, 3), "d");
    text(cx + 29 * k, cy + 52 * k, code[i], 40 * k, { align: "center", weight: 600, alpha: 0.95 });
  }
  const [sx, sy] = T(960, 852);
  text(sx, sy, "Scan with your phone", 23 * k, { align: "center", weight: 500, alpha: 0.55 });
  const [hx, hy] = T(960, 892);
  text(hx, hy, "or go to athion.me/activate and enter this code. It refreshes on its own.", 20 * k, { align: "center", alpha: 0.4 });
  // The phone: outline, screen, island, the member site's header, then the activate form.
  add(phone, "o");
  add(topRounded(px0, py0, pw, 900, 64), "d");
  add(rrect(P(201, 11)[0] - 62 * pk, P(0, 11)[1], 124 * pk, 36 * pk, 18 * pk, 4), "d");
  text(P(30, 34)[0], P(0, 34)[1], "9:41", 17 * pk, { weight: 600, alpha: 0.9 });
  // Header: the Athion mark at the left, search and the menu glyph at the right.
  const mk = 0.62 * pk, mx = P(24, 0)[0], my = P(0, 66)[1];
  add(MARK.map(([x, y]) => [mx + x * mk, my + y * mk] as V2), "o");
  add(circ(P(330, 0)[0], P(0, 86)[1], 7 * pk, 16), "d");
  add([[P(335, 0)[0], P(0, 91)[1]], [P(340, 0)[0], P(0, 96)[1]]], "d");
  add(rrect(P(362, 0)[0], P(0, 77)[1], 18 * pk, 16 * pk, 3 * pk, 2), "d");
  add([[P(368, 0)[0], P(0, 77)[1]], [P(368, 0)[0], P(0, 93)[1]]], "d");
  text(P(24, 0)[0], P(0, 172)[1], "Activate your TV", 31 * pk, { weight: 500, alpha: 0.95 });
  text(P(24, 0)[0], P(0, 204)[1], "Enter the code shown on your TV screen.", 13 * pk, { alpha: 0.55 });
  text(P(24, 0)[0], P(0, 246)[1], "TV code", 11 * pk, { alpha: 0.55 });
  const field = rrect(P(24, 0)[0], P(0, 254)[1], 320 * pk, 42 * pk, 4 * pk, 3);
  add(field, "d");
  const typed = "K7M4";
  // letter-spacing 0.2em on an 18pt field: one even advance per character.
  for (let i = 0; i < typed.length; i++) text(P(42 + i * 15, 0)[0], P(0, 282)[1], typed[i], 18 * pk, { align: "center", weight: 500, alpha: 0.95 });
  add([[P(36 + typed.length * 15 + 1, 0)[0], P(0, 264)[1]], [P(36 + typed.length * 15 + 1, 0)[0], P(0, 287)[1]]], "o");
  add(rrect(P(24, 0)[0], P(0, 312)[1], 78 * pk, 30 * pk, 4 * pk, 3), "d");
  text(P(63, 0)[0], P(0, 331)[1], "Activate", 13 * pk, { align: "center", weight: 500, alpha: 0.9 });
  const callouts: Callout[] = [
    { from: [...T(761, 758), 0], n: "code on the TV", d: [-30, 6] },
    { from: [...P(170, 296), 0], n: "code going in", d: [26, 30] },
    { from: [...T(770, 420), 0], n: "QR", d: [-28, -14] },
  ];
  return { lines, proj: ([x, y]) => [x, y], callouts, frame: FRAME };
}

// FIG. "The original, at home": the TV mid-film with the player's Quality panel open,
// confirming the file's own video is playing untouched. A close crop of the screen:
// the Video and Audio columns and the verdict, Delivery running off the right.
export function figUiPlayback(): Fig {
  const { lines, add, behind, text } = sheet();
  plate(add);
  const k = 1.17, tx0 = 60, ty0 = -250 * k;
  const T = (x: number, y: number): V2 => [tx0 + x * k, ty0 + y * k];
  // The sheet: full width, 440 tall, its bottom 244 above the screen's.
  const [p0x, p0y] = T(0, 396), [p1x, p1y] = T(1920, 836);
  const panel = rect(p0x, p0y, p1x - p0x, p1y - p0y);
  // The TV's left bezel and screen edge; it runs off the top, the right and the bottom.
  add(rrect(tx0 - 26, ty0 - 26, 1920 * k + 52, 1080 * k + 52, 14, 4), "o");
  add(rect(tx0, ty0, 1920 * k, 1080 * k), "d");
  // The film above the sheet: a kit under two lights, cut where the sheet covers it.
  const at = (x: number, y: number) => T(x, y);
  const cym = (cx: number, cy: number, rx: number) => Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * Math.PI * 2; return at(cx + Math.cos(a) * rx, cy + Math.sin(a) * rx * 0.16); });
  for (const [x0, x1] of [[980, 840], [1180, 1340]]) behind([at(x0, 160), at(x1, 420)], "f", [panel]);
  behind(cym(760, 330, 110), "d", [panel]); behind([at(760, 330), at(760, 420)], "f", [panel]);
  behind(cym(1260, 300, 140), "d", [panel]); behind([at(1260, 300), at(1260, 420)], "f", [panel]);
  behind(circ(...at(1010, 470), 150 * k, 72), "d", [panel]);
  behind(circ(...at(1010, 470), 122 * k, 72), "f", [panel]);
  behind(cym(880, 352, 70), "d", [panel]);
  // The sheet in front, with its three columns 80 in and 48 apart.
  add(panel, "o");
  const colW = (1920 - 160 - 96) / 3;
  const cols: [string, [string, string][]][] = [
    ["VIDEO", [["Resolution", "3840 × 2160  (4K)"], ["Frame rate", "23.976 fps"], ["Codec", "Dolby Vision (HEVC) · 10-bit"], ["Dynamic range", "Dolby Vision"]]],
    ["AUDIO", [["Format", "Dolby Digital+"], ["Channels", "5.1 Surround"], ["Sample rate", "48 kHz"], ["Source", "—"]]],
    ["DELIVERY", [["Stream declares", "61.4 Mb/s"], ["Delivered (measured)", "60.9 Mb/s"], ["Dropped frames", "0"], ["Delivery path", "Direct — bitstream untouched"]]],
  ];
  const rowY = (r: number) => 396 + 24 + 22 + 20 + 25 + r * 40;
  cols.forEach(([head, rows], c) => {
    const x = 80 + c * (colW + 48);
    const [hx, hy] = T(x, 396 + 24 + 18);
    text(hx, hy, head.split("").join(" "), 18 * k, { weight: 600, alpha: 0.45 });
    rows.forEach(([label, value], r) => {
      const [lx, ly] = T(x, rowY(r)), [vx] = T(x + colW, rowY(r));
      text(lx, ly, label, 21 * k, { alpha: 0.55 });
      text(vx, ly, value, 21 * k, { align: "right", weight: 600, alpha: 0.95 });
    });
  });
  // The verdict: the green dot (a ring filled with fine strokes) and its line.
  const [dx, dy] = T(87, 396 + 300);
  add(circ(dx, dy, 7 * k, 16), "o");
  for (const o of [-3.5, 0, 3.5]) { const h = Math.sqrt(49 - o * o) * k * 0.85; add([[dx - h, dy + o * k], [dx + h, dy + o * k]], "f"); }
  const [vx, vy] = T(108, 396 + 309);
  text(vx, vy, "Original quality — the file's video bitstream is playing untouched (3840 × 2160, no conversion; verified).", 24 * k, { weight: 600, alpha: 0.95 });
  // The chips under the sheet, Quality in focus.
  const chips: [string, number][] = [["Quality", 150], ["Subtitles", 168], ["Info", 112], ["Popup", 130]];
  let cx = 80;
  chips.forEach(([label, w], i) => {
    const [x, y] = T(cx, 872);
    add(rrect(x, y, w * k, 56 * k, 28 * k, 6), i === 0 ? "o" : "d");
    if (i === 0) { add(circ(x + 30 * k, y + 28 * k, 10 * k, 16), "d"); add([[x + 25 * k, y + 28 * k], [x + 29 * k, y + 32 * k], [x + 36 * k, y + 23 * k]], "d"); }
    else add(rrect(x + 21 * k, y + 19 * k, 18 * k, 18 * k, 5 * k, 2), "f");
    text(x + 50 * k, y + 36 * k, label, 22 * k, { weight: 500, alpha: i === 0 ? 0.95 : 0.6 });
    cx += w + 18;
  });
  // The transport: elapsed, the knob, the rest.
  const [b0x, by] = T(80, 968), [b1x] = T(1840, 968), kx = b0x + (b1x - b0x) * 0.68;
  add([[b0x, by], [kx, by]], "o"); add([[kx, by], [b1x, by]], "f"); add(circ(kx, by, 8 * k, 16), "o");
  text(b0x, by + 32 * k, "1:12:40", 20 * k, { mono: true, alpha: 0.6 });
  const callouts: Callout[] = [
    { from: [...T(80 + colW - 70, rowY(3) + 6), 0], n: "Dolby Vision", d: [24, 16] },
    { from: [dx, dy + 8 * k, 0], n: "verdict", d: [18, 22] },
  ];
  return { lines, proj: ([x, y]) => [x, y], callouts, frame: FRAME };
}

// FIG. "On the web too": a browser on prime.athion.me scrolled a little into the
// web app's home: the featured title's copy and buttons, then Continue watching
// with how far you got, the window running off the right and the bottom.
export function figUiWeb(): Fig {
  const { lines, add, text } = sheet();
  plate(add);
  // A 1200 px wide browser at 1.4 units per pixel.
  const k = 1.4, wx0 = 150, wy0 = 70;
  const W = (x: number, y: number): V2 => [wx0 + x * k, wy0 + y * k];
  add(topRounded(wx0, wy0, 1200 * k, 900, 16), "o");
  add([W(0, 40), W(1200, 40)], "d");
  for (let i = 0; i < 3; i++) add(circ(...W(20 + i * 18, 20), 5.5 * k, 14), "d");
  add([W(92, 14), W(86, 20), W(92, 26)], "d"); add([W(114, 14), W(120, 20), W(114, 26)], "d");
  add(rrect(...W(390, 8), 420 * k, 24 * k, 12 * k, 4), "d");
  add(rrect(...W(548, 15), 7 * k, 6 * k, 1.5 * k, 2), "f"); add(arc(...W(551.5, 15), 2.6 * k, Math.PI, Math.PI * 2, 8), "f");
  text(...W(562, 25), "prime.athion.me", 13 * k, { alpha: 0.75 });
  // Prime's header: the mark, Prime, the sections, search, settings, the athion.me pill.
  const hy = 40 + 32;
  const mk = 0.8 * k, [mx, my] = W(32, hy - 14);
  add(MARK.map(([x, y]) => [mx + x * mk, my + y * mk] as V2), "o");
  text(...W(90, hy + 5), "Prime", 15 * k, { weight: 500, alpha: 0.95 });
  const nav: [string, number, number][] = [["Home", 168, 0.95], ["Films", 230, 0.6], ["Shows", 288, 0.6], ["Live TV", 352, 0.6]];
  for (const [label, x, a] of nav) text(...W(x, hy + 5), label, 13 * k, { weight: 500, alpha: a });
  add(circ(...W(1012, hy - 1), 6 * k, 14), "d"); add([W(1016, hy + 3), W(1020, hy + 7)], "d");
  add(circ(...W(1054, hy), 6 * k, 14), "d"); add(circ(...W(1054, hy), 2.2 * k, 10), "f");
  add(rrect(...W(1078, hy - 18), 92 * k, 36 * k, 18 * k, 6), "d");
  text(...W(1124, hy + 5), "athion.me", 14 * k, { align: "center", weight: 500, alpha: 0.95 });
  // Scrolled: the foot of the featured still (a corridor's floor running to a door).
  const v0 = 40 + 64, heroBottom = v0 + 64;
  const [hx0] = W(32, 0), [hx1] = W(1168, 0), [, hb] = W(0, heroBottom), [, ht] = W(0, v0);
  add([[hx0, ht], [hx0, hb - 8 * k], ...arc(hx0 + 8 * k, hb - 8 * k, 8 * k, Math.PI, Math.PI / 2, 6).slice(1), [hx1 - 8 * k, hb], ...arc(hx1 - 8 * k, hb - 8 * k, 8 * k, Math.PI / 2, 0, 6).slice(1), [hx1, ht]], "d");
  const vpx = hx0 + (hx1 - hx0) * 0.6;
  for (const ex of [hx0 + (hx1 - hx0) * 0.08, hx0 + (hx1 - hx0) * 0.98]) add([[ex, hb], [ex + (vpx - ex) * 0.62, ht]], "f");
  add([[vpx - 38, ht + 34], [vpx - 38, ht + 6], [vpx + 38, ht + 6], [vpx + 38, ht + 34]], "f");
  // The featured copy and its buttons.
  const cy = heroBottom + 24;
  text(...W(32, cy + 14), "Continue watching", 13 * k, { weight: 500, alpha: 0.56 });
  text(...W(32, cy + 58), "Severance", 46 * k, { weight: 500, alpha: 0.95 });
  text(...W(32, cy + 86), "Season 2, episode 1 · Hello, Ms. Cobel", 15 * k, { alpha: 0.56 });
  add(rrect(...W(938, cy + 52), 112 * k, 40 * k, 20 * k, 6), "o");
  add([W(958, cy + 65), W(958, cy + 79), W(969, cy + 72), W(958, cy + 65)], "d");
  text(...W(978, cy + 78), "Resume", 14 * k, { weight: 500, alpha: 0.95 });
  add(rrect(...W(1062, cy + 52), 92 * k, 40 * k, 20 * k, 6), "d");
  text(...W(1108, cy + 78), "Details", 14 * k, { align: "center", weight: 500, alpha: 0.95 });
  // Continue watching: stills with progress, the first on the page's left edge.
  const ry = cy + 92 + 80 - 22;
  text(...W(32, ry), "Continue watching", 22 * k, { weight: 500, alpha: 0.95 });
  const cw = (1136 - 3 * 24) / 4, ch = (cw * 9) / 16;
  const cards: [string, string, number][] = [["Severance", "S2 E1 · Hello, Ms. Cobel", 0.42], ["Whiplash", "2014", 0.68], ["The Empire Strikes Back", "1980", 0.25], ["SpongeBob SquarePants", "S3 E4", 0.8]];
  cards.forEach(([t, sub, pct], i) => {
    const x = 32 + i * (cw + 24), y = ry + 18;
    add(rrect(...W(x, y), cw * k, ch * k, 6 * k, 4), "d");
    const [b0x, b0y] = W(x + 12, y + ch - 12), [b1x] = W(x + cw - 12, y + ch - 12), bx = b0x + (b1x - b0x) * pct;
    add([[b0x, b0y], [bx, b0y]], "o"); add([[bx, b0y], [b1x, b0y]], "f");
    text(...W(x, y + ch + 22), t, 15 * k, { weight: 500, alpha: 0.95 });
    text(...W(x, y + ch + 40), sub, 13 * k, { alpha: 0.56 });
  });
  const callouts: Callout[] = [
    { from: [...W(810, 20), 0], n: "address", d: [30, 2] },
    { from: [...W(300, cy + 40), 0], n: "featured", d: [30, -18] },
    { from: [...W(100, ry + 18 + ch - 12), 0], n: "progress", d: [22, -24] },
  ];
  return { lines, proj: ([x, y]) => [x, y], callouts, frame: FRAME };
}
