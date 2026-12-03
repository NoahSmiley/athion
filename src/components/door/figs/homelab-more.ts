// More Homelab figures, each drawn for one place on the site: the house in section
// with the rack and its cable runs (the home page card), the request that now comes
// straight to the rack (the September 23 news story), the network as a topology
// (the Homelab page's network row) and the access point on the ceiling (its Wi-Fi
// row). Link speeds come from the rack plan's cable schedule (src/lib/rack/cables.ts);
// no device or person is named.
import { type Callout, type Fig, type Kind, type Line, type V2, type V3, arc, arrow, circ, rect, rounded, rrect } from "./geom";

function sheet() {
  const lines: Line[] = [];
  const add = (pts: V2[], kind: Kind, extra: Partial<Line> = {}) => lines.push({ pts3: pts.map(([x, y]) => [x, y, 0] as V3), kind, ...extra });
  return { lines, add };
}
type Add = (pts: V2[], kind: Kind, extra?: Partial<Line>) => void;
const flat = (p: V3): V2 => [p[0], p[1]];

// Section hatching: 45-degree strokes clipped to an axis-aligned band.
function hatch(add: Add, x0: number, y0: number, x1: number, y1: number, step: number, kind: Kind = "f") {
  const h = y1 - y0;
  for (let s = x0 - h; s < x1; s += step) {
    let ax = s, ay = y1, bx = s + h, by = y0;
    if (ax < x0) { ay = y1 - (x0 - ax); ax = x0; }
    if (bx > x1) { by = y0 + (bx - x1); bx = x1; }
    if (bx - ax > 0.5) add([[ax, ay], [bx, by]], kind);
  }
}

// A dashed run: the polyline cut into short strokes.
function dashed(add: Add, pts: V2[], kind: Kind, on = 9, off = 6) {
  let carry = 0, drawing = true, cur: V2[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    let [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    let seg = Math.hypot(bx - ax, by - ay);
    const ux = (bx - ax) / seg, uy = (by - ay) / seg;
    while (seg > 0) {
      const left = (drawing ? on : off) - carry, step = Math.min(left, seg);
      ax += ux * step; ay += uy * step; seg -= step; carry += step;
      if (drawing) cur.push([ax, ay]);
      if (carry >= (drawing ? on : off) - 1e-6) {
        if (drawing && cur.length > 1) add(cur, kind);
        drawing = !drawing; carry = 0; cur = [[ax, ay]];
      }
    }
  }
  if (drawing && cur.length > 1) add(cur, kind);
}

// Keep only the runs of a polyline for which keep(point) holds.
function keepRuns(pts: V2[], keep: (p: V2) => boolean): V2[][] {
  const out: V2[][] = [];
  let cur: V2[] = [];
  for (const p of pts) {
    if (keep(p)) cur.push(p);
    else { if (cur.length > 1) out.push(cur); cur = []; }
  }
  if (cur.length > 1) out.push(cur);
  return out;
}

function globe(add: Add, cx: number, cy: number, r: number) {
  add(circ(cx, cy, r, 64), "o");
  add([[cx, cy - r], [cx, cy + r]], "d");
  for (const k of [0.45, 0.8]) add(Array.from({ length: 49 }, (_, i) => { const a = (i / 48) * Math.PI * 2; return [cx + Math.cos(a) * r * k, cy + Math.sin(a) * r] as V2; }), "d");
  add([[cx - r, cy], [cx + r, cy]], "d");
  for (const t of [-0.5, 0.5]) { const yy = cy + t * r, w = Math.sqrt(1 - t * t) * r; add([[cx - w, yy], [cx + w, yy]], "f"); }
}

// An arrowhead at the end of a path.
function head(add: Add, path: V2[], size: number, kind: Kind = "d") {
  const [, h] = arrow(path[path.length - 2], path[path.length - 1], size);
  add(h, kind);
}

// The U7 Pro's profile hung under a ceiling at y0: flat top, low dome beneath.
function apProfile(cx: number, y0: number, r: number, h: number): V2[] {
  const pts: V2[] = [];
  for (let k = 0; k <= 48; k++) {
    const x = -r + (2 * r * k) / 48, u = Math.abs(x) / r;
    pts.push([cx + x, y0 + h * Math.pow(Math.max(0, 1 - Math.pow(u, 3.4)), 0.42)]);
  }
  return pts;
}

// A small cabinet in elevation: frame, top cap, a few units near the top, feet.
function miniRack(add: Add, x: number, y: number, w: number, h: number, units = 4) {
  add(rect(x, y, w, h), "o");
  add([[x + w * 0.08, y + 3], [x + w * 0.92, y + 3]], "f");
  const u = h / 14;
  for (let i = 0; i < units; i++) add(rect(x + w * 0.12, y + u * (1 + i * 1.15), w * 0.76, u * 0.85), "d");
  add([[x + w * 0.12, y + h * 0.62], [x + w * 0.88, y + h * 0.62]], "f");
  for (const fx of [x + w * 0.15, x + w * 0.85]) add([[fx - 2, y + h], [fx - 2, y + h + 2.5], [fx + 2, y + h + 2.5], [fx + 2, y + h]], "d");
}

// FIG. The house in section: the rack downstairs, the runs inside the floor and
// walls to the access point, the television and the desk upstairs, and the coax
// coming in from the street.
export function figHouse(): Fig {
  const { lines, add } = sheet();
  const GY = 380;
  // Ground, with the earth hatched beneath it.
  add([[-80, GY], [480, GY]], "o");
  hatch(add, -80, GY, 480, GY + 12, 12);
  // Roof: a gable with its thickness.
  add([[-18, 160], [200, 44], [418, 160]], "o");
  add([[8, 160], [200, 61], [392, 160]], "d");
  // Ceiling under the roof, the upper floor and the ground slab, each hatched.
  add(rect(0, 150, 400, 10), "d"); hatch(add, 0, 150, 400, 160, 9);
  add(rect(12, 262, 376, 10), "d"); hatch(add, 12, 262, 388, 272, 9);
  add(rect(12, 370, 376, 10), "d"); hatch(add, 12, 370, 388, 380, 9);
  // Outer walls, cut.
  for (const x of [0, 388]) { add(rect(x, 160, 12, GY - 160), "o"); hatch(add, x, 160, x + 12, GY, 9); }
  // Partitions: downstairs with a door opening, upstairs full height.
  add([[176, 272], [176, 298], [184, 298], [184, 272]], "d");
  add([[236, 160], [236, 262]], "d"); add([[244, 160], [244, 262]], "d");
  // Downstairs left: the rack.
  miniRack(add, 40, 288, 46, 82, 5);
  // On that room's ceiling, the access point.
  add(apProfile(118, 272, 15, 5), "o");
  for (const r of [12, 22, 32]) add(arc(118, 278, r, Math.PI * 0.18, Math.PI * 0.82, 16), "f");
  // Downstairs right: the television on the back wall over a low cabinet.
  add(rect(214, 294, 70, 40), "o"); add(rect(217, 297, 64, 34), "f");
  add(rect(202, 352, 94, 18), "d"); add([[249, 352], [249, 370]], "f");
  // Upstairs left: a desk with a monitor; a wall plate beside it.
  add(rect(112, 228, 96, 4), "o");
  add([[116, 232], [116, 262]], "d"); add([[204, 232], [204, 262]], "d");
  add(rect(140, 198, 44, 24), "o"); add([[162, 222], [162, 228]], "d"); add([[152, 228], [172, 228]], "d");
  add(rect(216, 236, 8, 11), "d");
  add(rounded([[220, 247], [220, 252], [196, 252], [178, 222]], 4), "f");
  // Upstairs right: a window.
  add(rect(288, 188, 64, 50), "d"); add([[320, 188], [320, 238]], "f"); add([[288, 213], [352, 213]], "f");
  // The runs, in the floor between the storeys: up out of the rack, along the slab,
  // down to the access point, on to the television (inside the back wall, hidden)
  // and up to the desk's wall plate.
  add(rounded([[63, 288], [63, 267], [249, 267]], 3), "o");
  add([[118, 267], [118, 272]], "o");
  add([[249, 267], [249, 294]], "c");
  add([[220, 267], [220, 247]], "c");
  // The coax: from a pedestal at the street, under the ground and up into the rack.
  add(rect(-62, 346, 18, 34), "o"); add([[-64, 346], [-53, 338], [-42, 346]], "d");
  add(rounded([[-53, 380], [-53, 392], [52, 392], [52, 370]], 4), "c");
  add([[52, 370], [52, 365]], "o");
  const callouts: Callout[] = [
    { from: [40, 316, 0], d: [-60, -50] }, // the rack
    { from: [124, 277, 0], d: [24, 40] }, // the access point
    { from: [284, 312, 0], d: [26, -4] }, // the television
    { from: [-53, 338, 0], d: [-8, -40] }, // the coax from the street
  ];
  return { lines, proj: flat, callouts };
}

// FIG. Straight from the rack: the internet reaches the house by one solid path;
// above it, the old route through an intermediary, dashed and struck out.
export function figDirect(): Fig {
  const { lines, add } = sheet();
  const GY = 330;
  globe(add, 70, 250, 62);
  // The house in section with the rack inside.
  add([[340, GY], [600, GY]], "o"); hatch(add, 340, GY, 600, GY + 10, 10);
  add([[352, 214], [470, 122], [588, 214]], "o"); add([[374, 214], [470, 140], [566, 214]], "d");
  for (const x of [372, 556]) { add(rect(x, 214, 12, GY - 214), "o"); hatch(add, x, 214, x + 12, GY, 9); }
  add(rect(372, 208, 196, 6), "d");
  miniRack(add, 470, 248, 50, GY - 248, 5);
  // The direct path: one straight line into the rack.
  const direct: V2[] = [[136, 286], [466, 286]];
  add(direct, "o"); head(add, direct, 11, "o");
  // The old route: up, through the box, and down onto the roof. Dashed, struck out.
  const old: V2[] = rounded([[110, 200], [110, 96], [236, 96]], 14);
  dashed(add, old, "d");
  const old2: V2[] = rounded([[306, 96], [432, 96], [432, 146]], 14);
  dashed(add, old2, "d"); head(add, [[432, 120], [432, 148]], 8);
  add(rrect(236, 70, 70, 52, 5, 3), "o");
  for (let i = 0; i < 3; i++) { add(rrect(246, 79 + i * 12, 50, 8, 2, 2), "f"); add(circ(290, 83 + i * 12, 1.4, 8), "f"); }
  add([[222, 56], [320, 136]], "o"); add([[222, 136], [320, 56]], "o");
  const callouts: Callout[] = [
    { from: [70, 312, 0], d: [-10, 36] }, // the internet
    { from: [313, 62, 0], d: [30, -10] }, // the old intermediary, struck out
    { from: [300, 286, 0], d: [-16, 40] }, // the direct path
    { from: [520, 300, 0], d: [30, 30] }, // the rack
  ];
  return { lines, proj: flat, callouts };
}

// 19-inch faces, simplified, at a given scale: the five units the network uses.
const BODY = 442.4, UH = 43.7;
const portX = (i: number) => BODY / 2 + [-126.87, -9.61, 107.64][Math.floor(i / 8)] + ((i % 8) - 3.5) * 14.25;
function face(add: Add, kind: "modem" | "gateway" | "switch" | "panel" | "server", x: number, y: number, k: number) {
  const P = (pts: V2[]) => pts.map(([px, py]) => [x + px * k, y + py * k] as V2);
  const h = kind === "server" ? 176 : UH;
  add(P(rect(0, 0, BODY, h)), "o");
  const disp = (dx: number, dy: number) => { add(P(rrect(dx, dy, 21.5, 22.5, 2.2, 2)), "d"); add(P(circ(dx + 10.75, dy + 11.25, 4.4, 14)), "f"); };
  if (kind === "modem") { disp(4.9, 8.4); add(P(rect(383, 25.2, 14, 12.5)), "d"); }
  if (kind === "gateway") {
    disp(4, 8.4); add(P(rect(178, 7.3, 106.8, 29.1)), "d");
    for (let i = 0; i < 8; i++) add(P(rect(300 + (i % 4) * 16.6, i < 4 ? 9.5 : 23, 14, 12)), "f");
    add(P(rect(383, 23.5, 14, 12.3)), "d"); add(P(rect(402.8, 10, 16, 11.3)), "d"); add(P(rect(402.8, 25.6, 16, 11.3)), "d");
  }
  if (kind === "switch") {
    disp(4, 11);
    for (let i = 0; i < 24; i++) add(P(rect(portX(i) - 6.1, 21.3, 12.2, 12.6)), "f");
    add(P(rect(386.8, 25.8, 15.6, 12.3)), "d"); add(P(rect(404.4, 25.8, 15.6, 12.3)), "d");
  }
  if (kind === "panel") for (let i = 0; i < 24; i++) add(P(rect(portX(i) - 5.6, 16, 11.2, 12.5)), "f");
  if (kind === "server") {
    add(P(rrect(8, 18, 12, h - 36, 6, 3)), "d"); add(P(rrect(BODY - 20, 18, 12, h - 36, 6, 3)), "d");
    add(P(rrect(46, 16, BODY - 132, h - 32, 3, 2)), "d");
    for (let yy = 34; yy < h - 16; yy += 18) add(P([[52, yy], [BODY - 92, yy]]), "f");
    add(P(circ(BODY - 56, 26, 4.2, 12)), "d");
  }
}

// FIG. The network: coax into the modem, the modem to the gateway, a 10G trunk to
// the switch, the patch panel above it with its short cords, the house drops fanning
// out to the rooms (the ceiling access point on PoE), and the server.
export function figNetwork(): Fig {
  const { lines, add } = sheet();
  const k = 0.5, W = BODY * k;
  const M: V2 = [0, 250], G: V2 = [290, 250], S: V2 = [600, 250], P: V2 = [600, 222], SV: V2 = [600, 380];
  face(add, "modem", M[0], M[1], k); face(add, "gateway", G[0], G[1], k);
  face(add, "switch", S[0], S[1], k); face(add, "panel", P[0], P[1], k);
  face(add, "server", SV[0], SV[1], k);
  const lbl = (pts: V2[], label: string, at: V2, off: V2) => add(pts, "m", { label, at: [at[0], at[1], 0], off });
  // Coax from the street into the modem's back: a doubled line with a connector.
  add([[-120, 258], [-14, 258]], "d"); add([[-120, 263], [-14, 263]], "d");
  add(rect(-14, 254, 10, 13), "o"); add([[-4, 260.5], [0, 260.5]], "o");
  // Modem port -> gateway WAN, 1G.
  const mPort: V2 = [M[0] + 390 * k, M[1] + 37.7 * k], gWan: V2 = [G[0] + 390 * k, G[1] + 35.8 * k];
  add(rounded([mPort, [mPort[0], 296], [gWan[0], 296], gWan], 8), "o");
  lbl([[mPort[0] + 30, 296], [gWan[0] - 30, 296]], "1G", [(mPort[0] + gWan[0]) / 2, 296], [0, 11]);
  // Gateway SFP+ -> switch SFP+, the 10G trunk.
  const gSfp: V2 = [G[0] + 410.8 * k, G[1] + 36.9 * k], sSfp: V2 = [S[0] + 412.2 * k, S[1] + 38.1 * k];
  add(rounded([gSfp, [gSfp[0], 318], [sSfp[0], 318], sSfp], 8), "o");
  lbl([[gSfp[0] + 30, 318], [sSfp[0] - 30, 318]], "10G", [(gSfp[0] + sSfp[0]) / 2, 318], [0, 11]);
  // Short patch cords from the panel's front to the switch below, slot for port.
  const used = [8, 9, 20, 23];
  for (const i of used) {
    const x = S[0] + portX(i) * k;
    add(rounded([[x, P[1] + 28.5 * k], [x + 3, P[1] + 28.5 * k + 6], [x + 3, S[1] + 21.3 * k - 6], [x, S[1] + 21.3 * k]], 3), "d");
  }
  // House drops leave the panel's back and fan out to the rooms, nearest port lowest.
  const RX = 930;
  const room = (y: number) => add(rrect(RX - 34, y - 30, 104, 60, 4, 3), "f");
  const fan = (i: number, y: number, to: V2[], label: string) => {
    const x = P[0] + portX(i) * k;
    add(rounded([[x, P[1]], [x, y], ...to], 8), "o");
    lbl([[RX - 130, y], [RX - 70, y]], label, [RX - 100, y], [0, -9]);
  };
  fan(8, 56, [[RX - 34, 56]], "1G");
  fan(9, 126, [[RX - 34, 126]], "1G");
  // The access point's room: the drop runs in the ceiling and down into the AP.
  fan(20, 193, [[RX + 30, 193], [RX + 30, 198]], "2.5G");
  // A television, a desk with a monitor, and the AP under its ceiling.
  room(70); add(rect(RX - 4, 56, 44, 26), "o"); add(rect(RX - 1, 59, 38, 20), "f"); add([[RX + 18, 82], [RX + 18, 88]], "d"); add([[RX + 8, 88], [RX + 28, 88]], "d");
  room(140); add(rect(RX - 8, 150, 52, 3), "o"); add([[RX - 5, 153], [RX - 5, 168]], "d"); add([[RX + 41, 153], [RX + 41, 168]], "d");
  add(rect(RX + 6, 126, 24, 16), "o"); add([[RX + 18, 142], [RX + 18, 150]], "d");
  room(228);
  hatch(add, RX - 34, 188, RX + 70, 198, 7); add([[RX - 34, 198], [RX + 70, 198]], "d");
  add(apProfile(RX + 30, 198, 18, 6), "o");
  for (const r of [14, 24]) add(arc(RX + 30, 205, r, Math.PI * 0.2, Math.PI * 0.8, 14), "f");
  // Power over the same cable: a small bolt over the drop.
  add([[RX - 48, 170], [RX - 53, 179], [RX - 47, 179], [RX - 52, 188]], "d");
  // The server's cable: out of its side, up past the switch, into panel slot 24's back.
  const p24 = P[0] + portX(23) * k;
  add(rounded([[SV[0] + W, SV[1] + 44], [SV[0] + W + 40, SV[1] + 44], [SV[0] + W + 40, 205], [p24, 205], [p24, P[1]]], 10), "o");
  lbl([[SV[0] + W + 40, 300], [SV[0] + W + 40, 360]], "2.5G", [SV[0] + W + 40, 330], [20, 0]);
  const callouts: Callout[] = [
    { from: [M[0] + 60, M[1] + UH * k, 0], d: [-20, 44] }, // the modem
    { from: [G[0] + 120, G[1], 0], d: [-26, -40] }, // the gateway
    { from: [P[0] + 40, P[1], 0], d: [-30, -40] }, // the patch panel
    { from: [SV[0] + 60, SV[1] + 176 * k, 0], d: [-20, 30] }, // the server
  ];
  return { lines, proj: flat, callouts };
}

// FIG. The access point on the ceiling above the rack: joists and drywall in
// section, the AP's profile under the board, its coverage spreading into the room,
// and its one cable through a joist, across the bay and down the wall to the rack.
export function figCeiling(): Fig {
  const { lines, add } = sheet();
  const L = -900, WALL = 600, WT = 114.4, BREAK = 1150, AX = 285, AR = 103, AH = 46;
  // Subfloor, joists in section (crossed), and the ceiling board, hatched.
  add(rect(L, -170.7, WALL + WT + 40 - L, 18), "d"); hatch(add, L, -170.7, WALL + WT + 40, -152.7, 22);
  for (const cx of [-730, -324, 82, 488]) {
    add(rect(cx - 19, -152.7, 38, 140), "d");
    add([[cx - 19, -152.7], [cx + 19, -12.7]], "f"); add([[cx + 19, -152.7], [cx - 19, -12.7]], "f");
  }
  add(rect(L, -12.7, WALL - L, 12.7), "o"); hatch(add, L, -12.7, WALL, 0, 20);
  // The ceiling's cut ends on the left: a break line.
  add([[L, -170.7], [L, -100], [L - 14, -86], [L + 14, -70], [L, -56], [L, 0]], "d");
  // The wall on the right, cut: two boards, the cavity, the top plate under the joists.
  add([[WALL, 0], [WALL, BREAK]], "o"); add([[WALL + 12.7, -12.7], [WALL + 12.7, BREAK]], "d");
  add([[WALL + WT - 12.7, -12.7], [WALL + WT - 12.7, BREAK]], "d"); add([[WALL + WT, -152.7], [WALL + WT, BREAK]], "o");
  hatch(add, WALL, 0, WALL + 12.7, BREAK, 26); hatch(add, WALL + WT - 12.7, -12.7, WALL + WT, BREAK, 26);
  add(rect(WALL + 12.7, -12.7, WT - 25.4, 76), "d");
  add([[WALL + 12.7, -12.7], [WALL + WT - 12.7, 63.3]], "f"); add([[WALL + WT - 12.7, -12.7], [WALL + 12.7, 63.3]], "f");
  add([[WALL + 12.7, 25.3], [WALL + WT - 12.7, 25.3]], "f");
  // The access point under the board, with its light ring.
  add(apProfile(AX, 0, AR, AH), "o");
  add([[AX - AR, 0], [AX + AR, 0]], "d");
  add([[AX - 22, AH - 1.5], [AX + 22, AH - 1.5]], "d");
  // The rack under it, its top broken off by the room's lower edge.
  const RL = AX - 305, RR = AX + 305, RT = 440;
  add([[RL, BREAK], [RL, RT], [RR, RT], [RR, BREAK]], "o");
  add([[RL + 18, RT + 18], [RR - 18, RT + 18]], "d");
  add(rect(RL + 70, RT, 130, 8), "d");
  for (let i = 0; i < 4; i++) add(rect(RL + 64, RT + 60 + i * 52, RR - RL - 128, 40), "d");
  for (const x of [RL + 40, RR - 40]) add([[x, RT + 36], [x, BREAK]], "f");
  // Coverage: rings spreading from the AP, kept to the open room.
  const keep = (p: V2) => p[0] > L && p[0] < WALL && p[1] < BREAK && !(p[0] > RL - 6 && p[0] < RR + 6 && p[1] > RT - 6);
  [190, 340, 490, 640, 790, 940, 1090].forEach((r, i) => {
    for (const run of keepRuns(arc(AX, AH, r, 0.02, Math.PI - 0.02, 160), keep)) add(run, i % 2 ? "c" : "f");
  });
  // The cable: up through the board into the bay, through the joist, across to the
  // wall, down the cavity, out of a plate above the rack and into its top.
  const cable = rounded([[AX, -12.7], [AX, -86], [WALL + WT / 2, -86], [WALL + WT / 2, 360], [WALL, 360], [RR - 150, 360], [RR - 150, RT]], 16);
  add(cable, "o");
  add(circ(488, -86, 13, 20), "d");
  add(rect(WALL - 5, 340, 5, 40), "d");
  // The room's lower edge: a break line, and the dimension across the AP.
  add([[L, BREAK], [-150, BREAK], [-136, BREAK - 16], [-120, BREAK + 16], [-106, BREAK], [WALL, BREAK]], "d");
  add([[AX - AR, 8], [AX - AR, AH + 70]], "m"); add([[AX + AR, 8], [AX + AR, AH + 70]], "m");
  add([[AX - AR, AH + 60], [AX + AR, AH + 60]], "m", { label: "206", at: [AX, AH + 60, 0], off: [0, 13], ticks: true });
  const callouts: Callout[] = [
    { from: [AX - 70, 30, 0], d: [-36, 26] }, // the access point
    { from: [180, -86, 0], d: [-30, -30] }, // its cable in the bay
    { from: [AX - 490 * Math.cos(0.5), AH + 490 * Math.sin(0.5), 0], d: [-36, -10] }, // the coverage
    { from: [RL, RT + 520, 0], d: [-30, 22] }, // the rack
  ];
  return { lines, proj: flat, callouts };
}
