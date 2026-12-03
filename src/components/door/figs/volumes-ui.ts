// Volumes doing the thing, drawn in line: each figure is a product shot in the
// manner of openai.com/codex (a main screen bleeding off the frame, a panel in
// front of it showing the feature, real text), plotted by the pen. Every string
// is the app's own: the signal-path sheet (Views/Player/SignalPathSheet.swift and
// its preview data), the show page and audiobook player (Views/Books/ShowView.swift,
// BookPlayerView.swift, the published screenshots), the narration cluster
// (Reader/UI/NarrationStrip.swift), and the reader's pages as the published
// screenshots show them (Alice's Adventures in Wonderland, public domain).
import { type Callout, type Fig, type Kind, type Line, type Text, type V2, type V3, arc, bezier, circ, clipOut, inside, rounded, rrect, textLine } from "./geom";

const FRAME: [number, number, number, number] = [0, 0, 800, 450];

// Text widths in figure units: Helvetica's metrics, which OpenAI Sans tracks to
// within a percent or so, so boxes and split lines land on the words.
const AW: Record<string, number> = { " ": 278, "!": 278, '"': 355, "'": 191, ",": 278, "-": 333, ".": 278, ":": 278, ";": 278, "?": 556, "“": 333, "”": 333, "’": 222, "·": 278, "/": 278, "(": 333, ")": 333 };
const LOW = "abcdefghijklmnopqrstuvwxyz", LW = [556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500];
const UP = "ABCDEFGHIJKLMNOPQRSTUVWXYZ", UW = [667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611];
// The figures are only ever built in the browser, by the pen, so where a canvas is
// at hand the width is measured in the page's own sans (the one the pen types in).
let measurer: CanvasRenderingContext2D | null | undefined;
let sansFamily = "";
function tw(t: string, size: number, weight = 400): number {
  if (measurer === undefined && typeof document !== "undefined") {
    measurer = document.createElement("canvas").getContext("2d");
    sansFamily = getComputedStyle(document.documentElement).getPropertyValue("--font-sans").trim() || '"OpenAI Sans", system-ui, sans-serif';
  }
  if (measurer) {
    measurer.font = `${weight} 100px ${sansFamily}`;
    return measurer.measureText(t).width / 100 * size;
  }
  return estimate(t, size, weight);
}
function estimate(t: string, size: number, weight: number): number {
  let w = 0;
  for (const ch of t) w += AW[ch] ?? (LOW.includes(ch) ? LW[LOW.indexOf(ch)] : UP.includes(ch) ? UW[UP.indexOf(ch)] : 556);
  return (w / 1000) * size * 0.99 * (weight >= 600 ? 1.05 : weight >= 500 ? 1.02 : 1);
}

// A flat sheet: polylines, typed text, and a way to hide the back layer behind a
// panel in front (lines are cut, text under the panel is left out).
function sheet() {
  const lines: Line[] = [];
  const add = (pts: V2[], kind: Kind) => lines.push({ pts3: pts.map(([x, y]) => [x, y, 0] as V3), kind });
  const text = (x: number, y: number, s: string, size: number, o: Partial<Text> = {}) => lines.push(textLine(x, y, { s, size, ...o }));
  return { lines, add, text };
}

function hide(lines: Line[], masks: V2[][]): Line[] {
  const out: Line[] = [];
  for (const l of lines) {
    if (l.text && l.at) {
      const t = l.text, w = tw(t.s, t.size, t.weight), h = t.size, y = l.at[1];
      const x0 = t.align === "center" ? l.at[0] - w / 2 : t.align === "right" ? l.at[0] - w : l.at[0], x1 = x0 + w;
      const probes: V2[] = [];
      for (let k = 0; k <= 8; k++) for (const dy of [-0.8 * h, -0.35 * h, 0.15 * h]) probes.push([x0 + ((x1 - x0) * k) / 8, y + dy]);
      if (!probes.some((p) => masks.some((m) => inside(p, m)))) out.push(l);
      continue;
    }
    for (const run of clipOut(l.pts3.map(([x, y]) => [x, y] as V2), masks, 0.8)) out.push({ pts3: run.map(([x, y]) => [x, y, 0] as V3), kind: l.kind });
  }
  return out;
}

const flat = (p: V3): V2 => [p[0], p[1]];

// Small glyphs, drawn the way the app's SF Symbols read at this size.
function chevronDown(add: (p: V2[], k: Kind) => void, cx: number, cy: number, s: number) {
  add([[cx - s, cy - s / 2], [cx, cy + s / 2], [cx + s, cy - s / 2]], "d");
}
function chevronRight(add: (p: V2[], k: Kind) => void, cx: number, cy: number, s: number) {
  add([[cx - s / 2, cy - s], [cx + s / 2, cy], [cx - s / 2, cy + s]], "d");
}
function dots(add: (p: V2[], k: Kind) => void, cx: number, cy: number, gap: number) {
  for (const k of [-1, 0, 1]) add(circ(cx + k * gap, cy, 0.9, 8), "d");
}
function pauseBars(add: (p: V2[], k: Kind) => void, cx: number, cy: number, h: number) {
  const w = h * 0.24;
  add(rrect(cx - w * 1.6, cy - h / 2, w, h, w / 3, 2), "o");
  add(rrect(cx + w * 0.6, cy - h / 2, w, h, w / 3, 2), "o");
}
// gobackward.15 / goforward.30: a three-quarter circular arrow with the seconds inside.
function skip(s: ReturnType<typeof sheet>, cx: number, cy: number, r: number, secs: number, forward: boolean) {
  const a0 = forward ? -Math.PI / 2 + 0.35 : -Math.PI / 2 - 0.35, a1 = forward ? a0 + Math.PI * 1.75 : a0 - Math.PI * 1.75;
  s.add(arc(cx, cy, r, a0, a1, 30), "d");
  const tip: V2 = [cx + r * Math.cos(a0), cy + r * Math.sin(a0)], dir = forward ? 1 : -1;
  s.add([[tip[0] - dir * r * 0.45, tip[1] - r * 0.32], tip, [tip[0] - dir * r * 0.45, tip[1] + r * 0.32]], "d");
  s.text(cx, cy + r * 0.38, String(secs), r * 0.95, { align: "center", weight: 600, alpha: 0.9 });
}

function wrap(t: string, chars: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const w of t.split(" ")) {
    if ((line + " " + w).trim().length > chars && line) { out.push(line); line = w; } else line = (line + " " + w).trim();
  }
  if (line) out.push(line);
  return out;
}

// FIG. "Music that shows its work": the player with the quality badge ringed, its
// sheet What you're hearing open beside it proving the path, and the same sheet's
// verdict for a file that only claims to be hi-res.
export function figUiSignal(): Fig {
  const back = sheet();
  const { add, text } = back;
  // The iPhone player, from the published screenshot (660 px wide) at k.
  const px = 24, py = 26, pw = 262, ph = 568, k = 250 / 660, sx0 = px + 6, sy0 = py + 6;
  const S = (x: number, y: number): V2 => [sx0 + x * k, sy0 + y * k];
  add(rrect(px, py, pw, ph, 42, 10), "o");
  add(rrect(px + 6, py + 6, pw - 12, ph - 12, 37, 10), "d");
  add(rrect(S(240, 26)[0], S(240, 26)[1], 180 * k, 44 * k, 22 * k, 5), "d");
  text(S(70, 62)[0], S(70, 62)[1] + 4, "9:41", 11, { weight: 600 });
  const bx = S(552, 34);
  add(rrect(bx[0], bx[1], 17, 8, 2.5, 3), "f"); add([[bx[0] + 18.5, bx[1] + 2.5], [bx[0] + 18.5, bx[1] + 5.5]], "f");
  for (let i = 0; i < 4; i++) add([[bx[0] - 30 + i * 4, bx[1] + 8], [bx[0] - 30 + i * 4, bx[1] + 6 - i * 2]], "f");
  add(rounded([S(0, 150), S(0, 92), S(660, 92), S(660, 150)], 32 * k), "f");
  const c1 = S(68, 146), c2 = S(591, 146);
  add(circ(c1[0], c1[1], 10.5, 28), "f"); chevronDown(add, c1[0], c1[1] + 1, 3.6);
  add(circ(c2[0], c2[1], 10.5, 28), "f"); dots(add, c2[0], c2[1], 3.6);
  // The cover: a square of bending stripes.
  const [cx0, cy0] = S(72, 252), cw = 516 * k;
  add(rrect(cx0, cy0, cw, cw, 4, 3), "o");
  for (let i = -5; i <= 5; i++) {
    const t = cx0 + cw / 2 + i * cw * 0.075, b = cx0 + cw / 2 + i * cw * 0.088;
    add(bezier([t, cy0 + 2], [t - i * 2.2, cy0 + cw * 0.42], [b + i * 1.2, cy0 + cw * 0.72], [b, cy0 + cw - 2], 16), "f");
  }
  text(S(36, 865)[0], S(36, 865)[1] + 4, "First Light", 15, { weight: 600 });
  text(S(36, 907)[0], S(36, 907)[1] + 4, "Aster Vale", 12, { alpha: 0.55 });
  const h = S(590, 880);
  add([[h[0], h[1] + 5], ...arc(h[0] - 3, h[1] - 1, 3.2, Math.PI * 0.8, Math.PI * 1.95, 10), ...arc(h[0] + 3, h[1] - 1, 3.2, Math.PI * 1.05, Math.PI * 2.2, 10), [h[0], h[1] + 5]], "d");
  // The badge, ringed: what the sheet opens from.
  const badge: V2 = [S(36, 0)[0], 384];
  add(rrect(badge[0], badge[1], 190, 18, 9, 4), "d");
  add(circ(badge[0] + 9, badge[1] + 9, 1.4, 8), "d");
  text(badge[0] + 15, badge[1] + 12.3, "HI-RES LOSSLESS · FLAC · 24-bit / 96 kHz", 8.2, { weight: 500, alpha: 0.85 });
  const ringC: V2 = [badge[0] + 95, badge[1] + 9];
  add(arc(ringC[0], ringC[1], 104, 0, Math.PI * 2, 72).map(([x, y]) => [x, ringC[1] + (y - ringC[1]) * 0.17] as V2), "c");
  const sy = S(0, 1025)[1];
  add([[S(36, 0)[0], sy], [S(50, 0)[0], sy]], "d"); add(circ(S(56, 0)[0], sy, 3.6, 14), "d"); add([[S(62, 0)[0], sy], [S(624, 0)[0], sy]], "f");
  text(S(36, 0)[0], S(0, 1065)[1] + 4, "0:08", 10, { alpha: 0.55 });
  text(S(624, 0)[0], S(0, 1065)[1] + 4, "-3:50", 10, { alpha: 0.55, align: "right" });
  const pc = S(330, 1150);
  add(circ(pc[0], pc[1], 20, 36), "o");

  // What you're hearing, the sheet, in front of the phone's right side.
  const front = sheet();
  const X = 232, W = 356, Y = 20;
  const sheetOutline = rrect(X, Y, W, 520, 22, 8);
  front.add(sheetOutline, "o");
  front.add(rrect(X + W / 2 - 18, Y + 8, 36, 4, 2, 2), "f");
  front.text(X + 20, 62, "First Light", 10.5, { weight: 500, alpha: 0.55 });
  front.text(X + 20, 86, "What you're hearing", 18, { weight: 600 });
  front.text(X + 20, 118, "Bit-perfect, from the file to the output", 14, { weight: 600 });
  const rows: [string, string, string | null][] = [
    ["THE FILE", "FLAC · 24-bit / 96 kHz · 70.4 MB", "Intact: its audio matches the fingerprint it was made with. Real hi-res: its sound reaches 47.5 kHz."],
    ["ON ITS WAY", "The original file, unchanged", null],
    ["DECODED ON THIS IPHONE", "Bit-perfect", "142 seconds checked so far: every sample matches the file."],
    ["IN THE APP", "Untouched", "No level change, nothing mixed in."],
    ["LEAVING THE IPHONE", "FiiO KA17 · 96 kHz", "Your DAC runs at the file's own rate: nothing is converted."],
  ];
  const CX = X + 20, CW = W - 40, CY = 132;
  let y = CY;
  rows.forEach(([title, value, detail], i) => {
    if (i > 0) front.add([[CX + 30, y], [CX + CW, y]], "f");
    front.add(circ(CX + 15, y + 31, 3, 12), "d");
    front.text(CX + 30, y + 18, title, 8.5, { weight: 600, alpha: 0.55 });
    front.text(CX + 30, y + 35, value, 12.5, { weight: 600 });
    const lines = detail ? wrap(detail, 46) : [];
    lines.forEach((ln, j) => front.text(CX + 30, y + 52 + j * 14, ln, 10.5, { alpha: 0.55 }));
    y += 46 + lines.length * 14 + (lines.length ? 4 : 0);
  });
  front.add(rounded([[CX, 480], [CX, CY], [CX + CW, CY], [CX + CW, 480]], 14), "d");

  // The same sheet for a file that only claims hi-res: flagged.
  const flag = sheet();
  const FX = 570, FY = 230, FW = 220, FH = 168;
  const flagOutline = rrect(FX, FY, FW, FH, 16, 6);
  flag.add(flagOutline, "o");
  flag.text(FX + 16, FY + 26, "The file isn't what its", 13, { weight: 600 });
  flag.text(FX + 16, FY + 43, "label says", 13, { weight: 600 });
  flag.add([[FX + 16, FY + 58], [FX + FW - 16, FY + 58]], "f");
  flag.add([[FX + 20, FY + 88], [FX + 24, FY + 81], [FX + 28, FY + 88], [FX + 20, FY + 88]], "d");
  flag.text(FX + 36, FY + 76, "THE FILE", 8.5, { weight: 600, alpha: 0.55 });
  flag.text(FX + 36, FY + 92, "FLAC · 24-bit / 96 kHz", 12, { weight: 600 });
  wrap("Not real hi-res: nothing above 24 kHz, so it was made from a 44.1 or 48 kHz master.", 30).forEach((ln, j) => flag.text(FX + 36, FY + 110 + j * 14, ln, 10.5, { alpha: 0.55 }));

  const lines = [...hide(hide(back.lines, [sheetOutline]), [flagOutline]), ...hide(front.lines, [flagOutline]), ...flag.lines];
  const callouts: Callout[] = [
    { from: [X + W, 112, 0], d: [26, -26] },
    { from: [FX + FW - 30, FY, 0], d: [10, -40] },
  ];
  return { lines, proj: flat, callouts, frame: FRAME };
}

// FIG. "Audiobooks, and 1,615 nights of radio": the show page on the desktop,
// read a year at a time, and the iPhone in front holding your place in a book.
export function figUiAudiobooks(): Fig {
  const back = sheet();
  const { add, text } = back;
  const k = 0.6, D = (x: number, y: number): V2 => [16 + x * k, 18 + y * k];
  add(rrect(16, 18, 864, 540, 12, 6), "o");
  add([[16 + 91 * k, 18], [16 + 91 * k, 558]], "f");
  // The rail: the app's mark, Home, Library, Search.
  const m = D(26, 14);
  add(rrect(m[0], m[1], 40 * k, 40 * k, 9 * k, 4), "d");
  add([D(37, 44), D(39, 26), D(44, 22), D(49, 26), D(53, 40), D(57, 44)], "f");
  const home = D(45, 95);
  add([[home[0] - 6, home[1] + 6], [home[0] - 6, home[1] - 1], [home[0], home[1] - 6], [home[0] + 6, home[1] - 1], [home[0] + 6, home[1] + 6], [home[0] - 6, home[1] + 6]], "d");
  text(home[0], D(0, 121)[1], "Home", 8.5, { align: "center", alpha: 0.85 });
  const lib = D(45, 160);
  for (const dx of [-5, -1.5, 2]) add([[lib[0] + dx, lib[1] - 6], [lib[0] + dx, lib[1] + 6]], "d");
  add([[lib[0] + 4, lib[1] - 6], [lib[0] + 7, lib[1] + 6]], "d");
  text(lib[0], D(0, 186)[1], "Library", 8.5, { align: "center", alpha: 0.55 });
  const se = D(45, 223);
  add(circ(se[0] - 1, se[1] - 1, 4.5, 20), "d"); add([[se[0] + 2.4, se[1] + 2.4], [se[0] + 6, se[1] + 6]], "d");
  text(se[0], D(0, 250)[1], "Search", 8.5, { align: "center", alpha: 0.55 });
  const bk = D(255, 25);
  add(circ(bk[0], bk[1], 11, 28), "f"); add([[bk[0] + 2, bk[1] - 4], [bk[0] - 2, bk[1]], [bk[0] + 2, bk[1] + 4]], "d");
  // The show: its art, its name, who makes it, one pill.
  const [ax, ay] = D(241, 64), aw = 350 * k;
  add(rrect(ax, ay, aw, aw, 5, 3), "o");
  const [ix, iy] = D(263, 86);
  add(rrect(ix, iy, 306 * k, 306 * k, 1, 2), "f");
  text(D(416, 0)[0], D(0, 270)[1], "NL", 52, { align: "center", alpha: 0.7 });
  text(D(416, 0)[0], D(0, 462)[1], "Night Lines", 17, { align: "center", weight: 600 });
  text(D(416, 0)[0], D(0, 496)[1], "KNVR 1180 AM", 11, { align: "center", alpha: 0.6 });
  const [p0x, p0y] = D(236, 548);
  add(rrect(p0x, p0y, 360 * k, 48 * k, 24 * k, 6), "o");
  const pcx = D(416, 0)[0] - 18, pcy = D(0, 572)[1];
  add([[pcx - 3, pcy - 5], [pcx + 5, pcy], [pcx - 3, pcy + 5], [pcx - 3, pcy - 5]], "d");
  text(pcx + 10, pcy + 4.5, "Play", 12, { weight: 600 });
  // A thousand nights, a year at a time.
  const years = ["1994", "1995", "1996", "1997"];
  years.forEach((yr, i) => {
    const [cx, cy] = D(636 + i * 66, 64);
    add(rrect(cx, cy, 58 * k, 33 * k, 16.5 * k, 5), i === 0 ? "o" : "f");
    text(cx + 29 * k, cy + 24 * k, yr, 10.5, { align: "center", weight: i === 0 ? 600 : 400, alpha: i === 0 ? 1 : 0.7 });
  });
  text(D(636, 0)[0], D(0, 124)[1], "1994 · 260 episodes", 10.5, { alpha: 0.55 });
  const eps = ["Open Lines", "Stargazers", "The Long Drive Home", "Ham Radio Night", "Desert Weather", "Callers from the Road", "Lighthouse Keepers", "The Night Shift", "Old Mines of Nevada", "Shortwave Listening", "Insomnia Line"];
  const days = [3, 4, 5, 6, 7, 10, 11, 12, 13, 14, 17];
  const [lx, ly] = D(636, 140);
  add(rounded([[lx, 470], [lx, ly], [D(1295, 0)[0], ly], [D(1295, 0)[0], 470]], 8), "d");
  eps.forEach((t, i) => {
    const top = ly + i * 32.4;
    if (i > 0) add([[lx + 6, top], [D(1285, 0)[0], top]], "f");
    text(lx + 7, top + 15, t, 11.5);
    text(lx + 7, top + 27.5, `Jan ${days[i]}, 1994 · 12 min`, 9.5, { alpha: 0.55 });
    dots(add, D(1263, 0)[0], top + 16, 3.4);
  });

  // The iPhone in front: the audiobook player, your place in the book.
  const front = sheet();
  const X = 560, Y = 66, W = 230, H = 520;
  const phone = rrect(X, Y, W, H, 38, 10);
  front.add(phone, "o");
  front.add(rrect(X + 6, Y + 6, W - 12, H - 12, 33, 10), "d");
  front.add(rrect(X + W / 2 - 30, Y + 13, 60, 14, 7, 4), "d");
  front.text(X + 26, Y + 25, "9:41", 10, { weight: 600 });
  front.add(circ(X + 30, Y + 58, 9, 24), "f"); chevronDown(front.add, X + 30, Y + 59, 3);
  front.add(circ(X + W - 30, Y + 58, 9, 24), "f"); dots(front.add, X + W - 30, Y + 58, 3);
  // The book's cover, as a plain bound edition.
  const bx = X + W / 2 - 46, by = Y + 80;
  front.add(rrect(bx, by, 92, 138, 3, 3), "o");
  front.add(rrect(bx + 8, by + 8, 76, 30, 2, 2), "f");
  for (const yy of [by + 18, by + 28]) front.add([[bx + 16, yy], [bx + 76, yy]], "f");
  front.add([[bx + 6, by], [bx + 6, by + 138]], "f");
  front.text(X + 18, Y + 246, "Alice's Adventures in Wonderland", 11.2, { weight: 600 });
  front.text(X + 18, Y + 262, "Lewis Carroll", 10.5, { alpha: 0.55 });
  front.add(rrect(X + 16, Y + 274, W - 32, 26, 13, 6), "d");
  for (let i = 0; i < 3; i++) { front.add(circ(X + 29, Y + 282 + i * 5, 0.8, 6), "f"); front.add([[X + 33, Y + 282 + i * 5], [X + 41, Y + 282 + i * 5]], "f"); }
  front.text(X + 48, Y + 291, "Down the Rabbit-Hole", 11, { weight: 500 });
  chevronRight(front.add, X + W - 28, Y + 287, 3.2);
  const sy = Y + 318;
  front.add([[X + 18, sy], [X + 22, sy]], "d"); front.add(circ(X + 25, sy, 3.4, 12), "d"); front.add([[X + 28.4, sy], [X + W - 18, sy]], "f");
  front.text(X + 18, sy + 16, "0:07", 10, { alpha: 0.55 });
  front.text(X + W / 2, sy + 16, "12 min left", 10, { alpha: 0.55, align: "center" });
  front.text(X + W - 18, sy + 16, "-3:49", 10, { alpha: 0.55, align: "right" });
  const ty = sy + 52;
  front.add([[X + 26, ty - 6], [X + 26, ty + 6]], "d"); front.add([[X + 37, ty - 6], [X + 28, ty], [X + 37, ty + 6], [X + 37, ty - 6]], "d");
  skip(front, X + 72, ty, 11, 15, false);
  front.add(circ(X + W / 2, ty, 20, 36), "o"); pauseBars(front.add, X + W / 2, ty, 14);
  skip(front, X + W - 72, ty, 11, 30, true);
  front.add([[X + W - 26, ty - 6], [X + W - 26, ty + 6]], "d"); front.add([[X + W - 37, ty - 6], [X + W - 28, ty], [X + W - 37, ty + 6], [X + W - 37, ty - 6]], "d");

  const lines = [...hide(back.lines, [phone]), ...front.lines];
  const callouts: Callout[] = [
    { from: [D(665, 0)[0], D(0, 64)[1], 0], d: [-26, -30] },
    { from: [X + W - 46, Y, 0], d: [12, -32] },
  ];
  return { lines, proj: flat, callouts, frame: FRAME };
}

// FIG. "Books that read along": the page with the sentence being read boxed and
// the word being spoken picked out, the narration cluster floating at its foot.
export function figUiReadAlong(): Fig {
  const s = sheet();
  const { add, text } = s;
  add(rrect(20, 12, 900, 560, 14, 6), "o");
  const L = 50, size = 12.5, lh = 20.5, y0 = 50, ind = 24;
  const page: [string, boolean][] = [
    ["Suddenly a White Rabbit with pink eyes ran close by her. There was nothing so", true],
    ["very remarkable in that.", false],
    ["But when the Rabbit actually took a watch out of its waistcoat-pocket, and looked", true],
    ["at it, and then hurried on, Alice started to her feet. Burning with curiosity, she ran", false],
    ["across the field after it, and was just in time to see it pop down a large rabbit-hole", false],
    ["under the hedge. In another moment down went Alice after it, never once considering", false],
    ["how in the world she was to get out again.", false],
    ["The rabbit-hole went straight on like a tunnel for some way, and then dipped sud-", true],
    ["denly down. Alice had not a moment to think about stopping herself before she found", false],
  ];
  page.forEach(([t, indent], i) => text(L + (indent ? ind : 0), y0 + i * lh, t, size));
  // The sentence being read: from "Either" to "book-shelves.", the word "down" spoken now.
  const yS = y0 + page.length * lh, sp = tw(" ", size);
  const pre = "herself falling down what seemed to be a very deep well.";
  text(L, yS, pre, size);
  const xE = L + tw(pre, size) + sp;
  text(xE, yS, "Either the well was very", size);
  const y15 = yS + lh, pre15 = "deep, or she fell very slowly, for she had plenty of time as she went";
  text(L, y15, pre15, size);
  const xd = L + tw(pre15, size) + sp, dw = tw("down", size, 600);
  text(xd, y15, "down", size, { weight: 600 });
  text(xd + dw + sp, y15, "to look", size);
  const rest = [
    "about her, and to wonder what was going to happen next; first she tried to look down",
    "and make out what she was coming to, but it was too dark to see anything, and then",
    "she looked at the sides of the well, and noticed that they were filled with cupboards",
    "and book-shelves.",
  ];
  rest.forEach((t, i) => text(L, y15 + (i + 1) * lh, t, size));
  const R = L + Math.max(...[...rest, pre + " Either the well was very", pre15 + " down to look"].map((t) => tw(t, size))), yLast = y15 + rest.length * lh, xLast = L + tw(rest[rest.length - 1], size);
  const top = (y: number) => y - size * 0.95 - 2, bot = (y: number) => y + size * 0.4 + 2;
  const box: V2[] = [
    [xE - sp * 0.5, top(yS)], [R + 5, top(yS)], [R + 5, bot(yLast - lh)], [xLast + 6, bot(yLast - lh)], [xLast + 6, bot(yLast)],
    [L - 5, bot(yLast)], [L - 5, top(y15)], [xE - sp * 0.5, top(y15)], [xE - sp * 0.5, top(yS)],
  ];
  add(rounded(box, 3), "d");
  const pad = sp * 0.42;
  add(rrect(xd - pad, top(y15) + 1, dw + 2 * pad, bot(y15) - top(y15) - 2, 3, 3), "o");
  // The facing page, running off the edge.
  const RP = 690, right = [
    "Here and there she saw maps and pictures hung upon pegs. She took",
    "one of the shelves as she passed. It was labelled “ORANGE MARMALADE”",
    "her great disappointment it was empty. Alice thought to herself,",
    "this, I shall think nothing of tumbling down stairs. How brave they will",
    "home!”",
    "Down, down, down. Would the fall never come to an end? “I wonder",
    "miles I have fallen by this time,” she said aloud. “I must be getting",
    "the centre of the earth.”",
    "Presently she began again, and this time she thought of her cat.",
    "me very much tonight, I should think,” said Alice. “I hope they will",
  ];
  text(RP + 70, y0 - 2, "THE LONG FALL", 11.5, { weight: 500, alpha: 0.8 });
  right.forEach((t, i) => text(RP + (i === 5 || i === 8 ? ind : 0), y0 + 1.5 * lh + i * lh, t, size, { alpha: 0.8 }));
  // The narration cluster: back 15, play or pause, on 30, speed, sleep, pages follow.
  const CW = 310, CH = 44, CX = L + (R - L) / 2 - CW / 2, CY = yLast + 34;
  add(rrect(CX, CY, CW, CH, CH / 2, 10), "o");
  const my = CY + CH / 2;
  skip(s, CX + 34, my, 10, 15, false);
  add(circ(CX + 76, my, 16, 32), "o"); pauseBars(add, CX + 76, my, 12);
  skip(s, CX + 118, my, 10, 30, true);
  add([[CX + 146, my - 12], [CX + 146, my + 12]], "f");
  text(CX + 172, my + 4.5, "1x", 13, { weight: 600, align: "center" });
  const mx = CX + 214;
  add([...arc(mx, my, 8, Math.PI * 0.35, Math.PI * 1.65, 20), ...arc(mx + 4.5, my - 1, 6.5, Math.PI * 1.45, Math.PI * 0.55, 20).reverse()], "d");
  text(mx + 9, my - 3, "z", 7, { weight: 600 });
  const bxx = CX + 262;
  add([[bxx - 10, my - 6], [bxx - 1, my - 4], [bxx - 1, my + 8], [bxx - 10, my + 6], [bxx - 10, my - 6]], "d");
  add([[bxx + 8, my - 6], [bxx + 1, my - 4], [bxx + 1, my + 8], [bxx + 8, my + 6], [bxx + 8, my - 6]], "d");
  const callouts: Callout[] = [
    { from: [R + 5, (top(y15) + bot(y15 + 2 * lh)) / 2, 0], d: [24, 30] },
    { from: [CX, my, 0], d: [-40, 22] },
  ];
  return { lines: s.lines, proj: flat, callouts, frame: FRAME };
}

// FIG. "The book as it was set": the iPad reader in landscape, a two-page spread
// opening a chapter in the book's own type, the right page's corner lifting.
export function figUiReader(): Fig {
  const back = sheet();
  const { add, text } = back;
  const IX = 60, IY = 30, IW = 720, IH = 512;
  add(rrect(IX, IY, IW, IH, 30, 8), "o");
  const sx0 = IX + 14, sy0 = IY + 14, sw = IW - 28, shh = IH - 28;
  add(rrect(sx0, sy0, sw, shh, 18, 6), "d");
  add(circ(IX + 7, IY + IH / 2, 2.2, 10), "f");
  const mid = sx0 + sw / 2;
  add([[mid, sy0 + 20], [mid, sy0 + shh]], "f");
  const lpL = sx0 + 32, lpR = mid - 32, rpL = mid + 32, rpR = sx0 + sw - 32, size = 10.5, lh = 16.5, chars = 51;
  const lc = (lpL + lpR) / 2, rc = (rpL + rpR) / 2;
  text(lc, sy0 + 28, "Alice's Adventures in Wonderland", 9, { align: "center", alpha: 0.5 });
  text(rc, sy0 + 28, "Down the Rabbit-Hole", 9, { align: "center", alpha: 0.5 });
  text(lc, sy0 + 84, "Down the Rabbit-Hole", 19, { align: "center" });
  const p1 = "Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do. Once or twice she had peeped into the book her sister was reading, but it had no pictures or conversations in it. “And what is the use of a book,” thought Alice, “without pictures or conversations?”";
  const p2 = "Suddenly a White Rabbit with pink eyes ran close by her. There was nothing so very remarkable in that.";
  const p3 = "But when the Rabbit actually took a watch out of its waistcoat-pocket, and looked at it, and then hurried on, Alice started to her feet. Burning with curiosity, she ran across the field after it, and was just in time to see it pop down a large rabbit-hole under the hedge.";
  let y = sy0 + 124;
  [p1, p2, p3].forEach((p, pi) => {
    wrap(p, pi === 0 ? chars : chars - 4).forEach((ln, i) => {
      text(lpL + (pi > 0 && i === 0 ? 18 : 0), y, ln, size);
      y += lh;
    });
  });
  text(rc, sy0 + 64, "THE LONG FALL", 11, { align: "center", weight: 500, alpha: 0.85 });
  const q1 = "Here and there she saw maps and pictures hung upon pegs. She took down a jar from one of the shelves as she passed. It was labelled “ORANGE MARMALADE”, but to her great disappointment it was empty.";
  const q2 = "Down, down, down. Would the fall never come to an end? “I wonder how many miles I have fallen by this time,” she said aloud. “I must be getting somewhere near the centre of the earth.”";
  const q3 = "Presently she began again, and this time she thought of her cat. “Dinah will miss me very much tonight, I should think,” said Alice.";
  y = sy0 + 96;
  [q1, q2, q3].forEach((p, pi) => {
    wrap(p, pi === 0 ? chars : chars - 4).forEach((ln, i) => {
      text(rpL + (pi > 0 && i === 0 ? 18 : 0), y, ln, size);
      y += lh;
    });
  });
  // The corner lifting: fold from A on the top edge to B on the right edge, the
  // flap swung over to C, with a soft curve on its edges.
  const P: V2 = [sx0 + sw, sy0], A: V2 = [P[0] - 62, P[1]], B: V2 = [P[0], P[1] + 78];
  const ux = B[0] - A[0], uy = B[1] - A[1], ul = Math.hypot(ux, uy), u: V2 = [ux / ul, uy / ul];
  const vx = P[0] - A[0], vy = P[1] - A[1], dp = vx * u[0] + vy * u[1];
  const C: V2 = [A[0] + 2 * dp * u[0] - vx, A[1] + 2 * dp * u[1] - vy];
  const fold = bezier(A, [A[0] + ux * 0.3 - 6, A[1] + uy * 0.3 + 4], [A[0] + ux * 0.7 - 6, A[1] + uy * 0.7 + 4], B, 16);
  const flapEdge1 = bezier(A, [A[0] - 8, A[1] + 30], [C[0] + 4, C[1] - 26], C, 14);
  const flapEdge2 = bezier(C, [C[0] + 30, C[1] + 14], [B[0] - 26, B[1] + 2], B, 14);
  const flap: V2[] = [...flapEdge1, ...flapEdge2.slice(1), ...fold.slice().reverse().slice(1)];
  const corner: V2[] = [A, P, B, ...fold.slice().reverse().slice(1)];
  const lines = hide(back.lines, [flap, corner]);
  const front = sheet();
  front.add(flapEdge1, "o"); front.add(flapEdge2, "o"); front.add(fold, "o");
  for (const t of [0.3, 0.55, 0.78]) {
    const a: V2 = [A[0] + (C[0] - A[0]) * t, A[1] + (C[1] - A[1]) * t], b: V2 = [B[0] + (C[0] - B[0]) * t, B[1] + (C[1] - B[1]) * t];
    front.add([a, b], "f");
  }
  const callouts: Callout[] = [
    { from: [lc - tw("Down the Rabbit-Hole", 19) / 2 - 4, sy0 + 78, 0], d: [-26, -30] },
    { from: [(A[0] + C[0]) / 2 + 4, (A[1] + C[1]) / 2 - 2, 0], d: [-8, -36] },
  ];
  return { lines: [...lines, ...front.lines], proj: flat, callouts, frame: FRAME };
}
