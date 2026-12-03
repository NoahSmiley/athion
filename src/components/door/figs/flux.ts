// Flux, drawn as patent figures: the desktop app with a voice room open, and how a
// private message travels: each device keeps its own key, both derive the same
// shared key, and the server in between only ever holds ciphertext.
import { type Callout, type Fig, type Kind, type Line, type V2, type V3, arrow, circ, rect, rng, rrect } from "./geom";

function sheet() {
  const lines: Line[] = [];
  const add = (pts: V2[], kind: Kind, extra: Partial<Line> = {}) => lines.push({ pts3: pts.map(([x, y]) => [x, y, 0] as V3), kind, ...extra });
  return { lines, add };
}
const flat = (p: V3): V2 => [p[0], p[1]];

// FIG. The Flux app: servers, channels, the conversation, and a voice room with
// four people in it, one of them speaking.
export function figFluxApp(): Fig {
  const { lines, add } = sheet();
  const W = 320, H = 180, R = rng(21);
  add(rrect(0, 0, W, H, 6, 6), "o");
  for (const x of [9, 17, 25]) add(circ(x, 7, 2.2, 16), "f");
  add([[0, 14], [W, 14]], "d");
  // The rail of servers: home, a divider, three servers and an add button.
  const RW = 24;
  add([[RW, 14], [RW, H]], "d");
  add(rrect(5, 20, 14, 14, 4.5, 4), "d");
  add([[8, 38.5], [16, 38.5]], "f");
  for (const [i, y] of [52, 70, 88].entries()) {
    add(circ(12, y, 7, 32), "d");
    if (i === 0) add([[1.2, y - 5], [1.2, y + 5]], "o");
  }
  add(circ(12, 106, 7, 32), "f"); add([[9, 106], [15, 106]], "f"); add([[12, 103], [12, 109]], "f");
  // The channel list: the server's name, text channels, a voice channel with two people, and you.
  const CX = RW, CW = 66, cx = CX + 7;
  add([[CX + CW, 14], [CX + CW, H]], "d");
  add([[cx, 23], [cx + 34, 23]], "d"); add([[CX, 30], [CX + CW, 30]], "f");
  const hash = (x: number, y: number, k: Kind) => {
    add([[x + 1.4, y - 2.6], [x + 0.6, y + 2.6]], k); add([[x + 3.6, y - 2.6], [x + 2.8, y + 2.6]], k);
    add([[x - 0.2, y - 1], [x + 4.4, y - 1]], k); add([[x - 0.6, y + 1.1], [x + 4, y + 1.1]], k);
  };
  add([[cx, 38], [cx + 22, 38]], "f");
  for (const [i, y] of [46, 55, 64, 73].entries()) {
    if (i === 1) add(rrect(CX + 3, y - 4.4, CW - 6, 8.8, 2.4, 3), "d");
    hash(cx, y, i === 1 ? "d" : "f");
    add([[cx + 8, y], [cx + 8 + [26, 20, 30, 16][i], y]], i === 1 ? "d" : "f");
  }
  add([[cx, 88], [cx + 20, 88]], "f");
  const vy = 97;
  add([[cx, vy - 1.8], [cx + 1.6, vy - 1.8], [cx + 3.6, vy - 3.4], [cx + 3.6, vy + 3.4], [cx + 1.6, vy + 1.8], [cx, vy + 1.8], [cx, vy - 1.8]], "d");
  add([[cx + 8, vy], [cx + 36, vy]], "d");
  for (const [i, y] of [106, 114].entries()) { add(circ(cx + 11, y, 2.6, 16), "f"); add([[cx + 17, y], [cx + 17 + [22, 16][i], y]], "f"); }
  add([[CX, H - 20], [CX + CW, H - 20]], "f");
  add(circ(cx + 4, H - 10, 4, 24), "d"); add([[cx + 12, H - 12], [cx + 34, H - 12]], "d"); add([[cx + 12, H - 7.5], [cx + 26, H - 7.5]], "f");
  // The conversation: the channel's name, messages, and the composer.
  const MX = CX + CW, MW = 142, mx = MX + 9, VX = MX + MW;
  add([[VX, 14], [VX, H]], "d");
  hash(mx, 23, "d"); add([[mx + 8, 23], [mx + 38, 23]], "d"); add([[MX, 30], [VX, 30]], "f");
  let y = 40;
  for (const n of [2, 1, 3, 2]) {
    add(circ(mx + 5, y + 3, 5, 28), "d");
    add([[mx + 15, y], [mx + 15 + 18 + R() * 12, y]], "d");
    add([[mx + 15 + 36, y], [mx + 15 + 46, y]], "f");
    for (let k = 0; k < n; k++) add([[mx + 15, y + 6 + k * 5], [mx + 15 + (k === n - 1 ? 50 + R() * 50 : 104 + R() * 10), y + 6 + k * 5]], "f");
    y += 14 + n * 5;
  }
  add(rrect(MX + 7, H - 20, MW - 14, 13, 4, 4), "d");
  add(circ(MX + 15, H - 13.5, 3, 16), "f"); add([[MX + 13.4, H - 13.5], [MX + 16.6, H - 13.5]], "f"); add([[MX + 15, H - 15.1], [MX + 15, H - 11.9]], "f");
  add([[MX + 23, H - 13.5], [MX + 66, H - 13.5]], "f");
  // The voice room: four tiles, one speaking, and the controls.
  const vx = VX + 6, tw = 38, th = 31, tg = 4;
  add([[vx, 23], [vx + 30, 23]], "d"); add([[VX, 30], [W, 30]], "f");
  for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
    const x = vx + c * (tw + tg), ty = 38 + r * (th + tg), cx2 = x + tw / 2, cy = ty + th / 2 - 2;
    add(rrect(x, ty, tw, th, 3, 4), "d");
    add(circ(cx2, cy, 6.5, 32), "d");
    add([[x + 4, ty + th - 4.5], [x + 15, ty + th - 4.5]], "f");
    if (r === 0 && c === 1) { add(circ(cx2, cy, 9, 40), "o"); add(rrect(x + 1.4, ty + 1.4, tw - 2.8, th - 2.8, 2.2, 4), "f"); }
  }
  const by = H - 22;
  add(rrect(vx + 2, by, 2 * tw + tg - 4, 14, 7, 6), "d");
  for (let i = 0; i < 3; i++) add(circ(vx + 13 + i * 13, by + 7, 3.4, 20), "f");
  add(rrect(vx + 50, by + 3.6, 22, 6.8, 3.4, 4), "d");
  const callouts: Callout[] = [
    { from: [5, 100, 0], n: "servers", d: [-14, 20] },
    { from: [CX + 26, H, 0], n: "channels", d: [-14, 32] },
    { from: [MX + 60, H, 0], n: "conversation", d: [10, 32] },
    { from: [vx + tw + tg + tw - 1, 50, 0], n: "speaking", d: [14, 20] },
  ];
  return { lines, proj: flat, callouts };
}

// A key as patent drawings show one: the bow (ring), the blade, and the bit's teeth.
// dir 1 points the blade right, -1 left; private keys get a second ring in the bow.
function key(add: (p: V2[], k: Kind) => void, x: number, y: number, s: number, dir: 1 | -1, priv: boolean, kind: Kind) {
  const X = (u: number) => x + dir * u * s, Y = (v: number) => y + v * s;
  add(circ(x, y, 5 * s, 32), kind);
  add(circ(x, y, 1.8 * s, 16), "f");
  if (priv) add(circ(x, y, 3.6 * s, 28), "f");
  add([[X(4.9), Y(-1.2)], [X(26), Y(-1.2)], [X(26), Y(4)], [X(23), Y(4)], [X(23), Y(2.6)], [X(20.5), Y(2.6)], [X(20.5), Y(4.2)], [X(17.5), Y(4.2)], [X(17.5), Y(1.2)], [X(4.9), Y(1.2)]], kind);
}

// A small laptop in front elevation: screen, its glass, and the base.
function laptop(add: (p: V2[], k: Kind) => void, x: number, y: number) {
  add(rrect(x, y, 86, 54, 3, 4), "o");
  add(rect(x + 4, y + 4, 78, 44), "f");
  add(rrect(x - 8, y + 55, 102, 4, 1.6, 3), "o");
  add([[x + 33, y + 55], [x + 35, y + 57], [x + 51, y + 57], [x + 53, y + 55]], "f");
}

// An envelope, sealed: the flap, and a small padlock on its corner.
function envelope(add: (p: V2[], k: Kind) => void, x: number, y: number) {
  add(rect(x, y, 22, 14), "d");
  add([[x, y], [x + 11, y + 8], [x + 22, y]], "d");
  add(rect(x + 15, y + 9, 7, 5.6), "d");
  add(Array.from({ length: 13 }, (_, k) => { const a = Math.PI + (k / 12) * Math.PI; return [x + 18.5 + 2.2 * Math.cos(a), y + 9 + 2.2 * Math.sin(a)] as V2; }), "d");
}

// FIG. Encryption: two devices, each keeping its private key inside; the shared key
// both derive; the message crossing a server that sees only ciphertext.
export function figKeys(): Fig {
  const { lines, add } = sheet();
  const BW = 112, BH = 124, L = 0, Rx = 330, mid = (L + BW + Rx) / 2;
  // Each device's boundary, with its laptop, its private key inside, its public key on the edge.
  for (const [bx, dir] of [[L, 1], [Rx, -1]] as const) {
    add(rrect(bx, 0, BW, BH, 8, 6), "c");
    laptop(add, bx + 13, 14);
    key(add, dir === 1 ? bx + 22 : bx + BW - 22, 102, 1.25, dir, true, "o");
    key(add, dir === 1 ? bx + BW - 32 : bx + 32, -18, 1, dir === 1 ? 1 : -1, false, "d");
  }
  // The shared key, derived on both sides from the other's public key: one key on the middle line.
  add([[mid, -48], [mid, BH + 6]], "c");
  key(add, mid - 13, -34, 1.15, 1, false, "o");
  add([[L + BW - 4, -18], [mid - 21, -30]], "f");
  add([[Rx + 4, -18], [mid + 21, -30]], "f");
  // The message: sealed on one device, across the server, opened on the other.
  const SX = mid - 36, SY = 26, SW = 72, SH = 52, my = SY + SH / 2;
  add(rect(SX, SY, SW, SH), "o");
  // Hatched through: inside the server the message is only ciphertext.
  for (let c = -SH + 2.1; c < SW; c += 4.2) {
    const x0 = Math.max(c, 0), x1 = Math.min(c + SH, SW);
    if (x1 > x0) add([[SX + x0, SY + SH - (x0 - c)], [SX + x1, SY + SH - (x1 - c)]], "f");
  }
  for (const [x0, x1, ex] of [[L + BW + 1, SX, L + BW + 8], [SX + SW, Rx - 1, SX + SW + 8]]) {
    add([[x0, my], [ex, my]], "d");
    envelope(add, ex + 2, my - 7);
    for (const a of arrow([ex + 26, my], [x1, my], 4.5)) add(a, "d");
  }
  const callouts: Callout[] = [
    { from: [L + 16, 107, 0], n: "private key", d: [-12, 32] },
    { from: [Rx + BW - 30, BH, 0], n: "device", d: [10, 30] },
    { from: [mid + 13, -36, 0], n: "shared key", d: [40, -8] },
    { from: [SX + SW, SY + SH, 0], n: "server", d: [26, 34] },
  ];
  return { lines, proj: flat, callouts };
}
