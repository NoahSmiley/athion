// Flux shown doing what the Flux page says, drawn in line from the app's own screens
// and strings (~/projects/fluxchat: DMChatView, DMSidebar, CallSecurity,
// ParticipantTile, StreamsTab, NowPlayingBar). People are the demo cast from the
// site's Flux screenshots; codes and key fingerprints are made up.
import type { Callout, Fig } from "./geom";
import { avatar, compose, glyph, layer, wrap } from "./ui-line-kit";

const FRAME: [number, number, number, number] = [0, 0, 620, 349];

// FIG. "Keys that never leave your device": a direct message with maya, end-to-end
// encrypted, and in front the panel that says who holds the keys, each person's
// device key fingerprint, and the code everyone in a call can compare.
export function figUiKeys(): Fig {
  const W = layer();
  const wx = 24, wy = 30;
  W.box(wx, wy, 760, 420, 12, "o");
  glyph.lights(W, wx + 13, wy + 10);
  W.line([[wx, wy + 20], [wx + 760, wy + 20]], "f");
  // The rail and the direct messages column.
  W.line([[wx + 34, wy + 20], [wx + 34, wy + 420]], "f");
  ["N", "A", "J", "M", "S", "T"].forEach((n, i) => avatar(W, wx + 17, wy + 48 + i * 28, 10, n));
  const sx = wx + 34, cx = wx + 176;
  W.line([[cx, wy + 20], [cx, wy + 420]], "f");
  W.text(sx + 12, wy + 40, "Direct messages", 9, { weight: 500 });
  glyph.lock(W, cx - 16, wy + 37, 1.2);
  W.line([[sx, wy + 50], [cx, wy + 50]], "f");
  W.text(sx + 12, wy + 66, "CONVERSATIONS", 7, { alpha: 0.5, weight: 500 });
  ["alex", "james", "maya", "sarah", "theo"].forEach((n, i) => {
    const y = wy + 84 + i * 22;
    if (n === "maya") W.box(sx + 6, y - 9, cx - sx - 12, 18, 5, "f");
    avatar(W, sx + 20, y, 7, n);
    W.text(sx + 34, y + 3, n, 8.5, { alpha: n === "maya" ? 0.95 : 0.7 });
  });
  // The conversation.
  avatar(W, cx + 18, wy + 37, 8, "maya");
  W.text(cx + 32, wy + 40, "maya", 9, { weight: 500 });
  W.text(cx + 58, wy + 40, "Online", 8, { alpha: 0.5 });
  W.line([[cx, wy + 50], [wx + 760, wy + 50]], "f");
  avatar(W, cx + 38, wy + 88, 24, "maya");
  W.text(cx + 14, wy + 132, "maya", 14, { weight: 500 });
  W.text(cx + 14, wy + 148, "This is the beginning of your direct messages with maya.", 8, { alpha: 0.6 });
  glyph.lock(W, cx + 18, wy + 161, 1);
  W.text(cx + 26, wy + 164, "End-to-end encrypted", 8, { alpha: 0.85 });
  W.line([[cx + 14, wy + 186], [cx + 120, wy + 186]], "f").line([[cx + 150, wy + 186], [wx + 760, wy + 186]], "f");
  W.text(cx + 135, wy + 189, "Today", 7, { align: "center", alpha: 0.5 });
  const msg = (y: number, who: string, s: string) => {
    avatar(W, cx + 24, y, 9, who);
    W.text(cx + 40, y - 3, who, 8.5, { weight: 500 });
    W.text(cx + 40 + who.length * 4.6 + 6, y - 3, "1h ago", 7, { alpha: 0.45 });
    W.text(cx + 40, y + 9, s, 8.5, { alpha: 0.82 });
  };
  msg(wy + 212, "maya", "anyone around tonight? thinking we finally finish the raid");
  msg(wy + 246, "noah", "pushed the new voice build an hour ago, restart the app before you hop in");
  W.box(cx + 14, wy + 282, 600, 26, 8, "d");
  W.text(cx + 28, wy + 299, "+", 11, { alpha: 0.6 });
  W.text(cx + 44, wy + 299, "Message @maya", 8.5, { alpha: 0.45 });

  // In front: who holds the keys.
  const P = layer();
  const px = 372, py = 92, pw = 236, ph = 236;
  P.box(px, py, pw, ph, 10, "o");
  glyph.lock(P, px + 18, py + 20, 1.3);
  P.text(px + 28, py + 24, "End-to-end encrypted", 10, { weight: 500 });
  wrap("Only the people below hold this call's keys. The server passes the audio and screen share along but can't hear or see them.", 52)
    .forEach((s, i) => P.text(px + 14, py + 44 + i * 11, s, 7.5, { alpha: 0.7 }));
  P.line([[px, py + 78], [px + pw, py + 78]], "f");
  P.text(px + 14, py + 94, "CALL CODE", 7, { alpha: 0.5, weight: 500 });
  P.text(px + 14, py + 112, "41207 88315 06492", 11, { mono: true });
  P.text(px + 14, py + 127, "73158 29940 51873", 11, { mono: true });
  wrap("Everyone in the call sees the same code. If someone reads you a different one, somebody is between you.", 54)
    .forEach((s, i) => P.text(px + 14, py + 143 + i * 10, s, 7, { alpha: 0.55 }));
  P.line([[px, py + 168], [px + pw, py + 168]], "f");
  P.text(px + 14, py + 184, "WHO CAN HEAR THIS CALL", 7, { alpha: 0.5, weight: 500 });
  P.text(px + 14, py + 202, "noah (you)", 8, {});
  P.text(px + pw - 14, py + 202, "3f9a 1c07 82de 5b41 a6e0 77c2", 7, { mono: true, align: "right", alpha: 0.6 });
  P.line([[px + 14, py + 210], [px + pw - 14, py + 210]], "f");
  P.text(px + 14, py + 224, "maya", 8, {});
  P.text(px + pw - 14, py + 224, "c81e 0b5a 9f33 2d70 e4a1 6b09", 7, { mono: true, align: "right", alpha: 0.6 });

  const lines = compose([{ layer: W }, { layer: P, covers: [[px - 3, py - 3, pw + 6, ph + 6]] }]);
  const callouts: Callout[] = [
    { from: [cx + 70, wy + 162, 0], d: [-26, 40] }, // the encrypted note in the conversation
    { from: [px + 150, py + 224, 0], d: [-14, 32] }, // a device key fingerprint
  ];
  return { lines, proj: ([x, y]) => [x, y], callouts, frame: FRAME };
}

// FIG. "Voice without the room": the Lounge with four people; alex's volume turned
// up from his tile, noah live on screen share with the quality menu open, and the
// room's shared Spotify session under the tiles.
export function figUiVoiceRoom(): Fig {
  const W = layer();
  const wx = -40, wy = 30;
  W.box(wx, wy, 820, 420, 12, "o");
  W.line([[wx, wy + 20], [wx + 820, wy + 20]], "f");
  // Rail (off the edge) and the channel list.
  W.line([[wx + 34, wy + 20], [wx + 34, wy + 420]], "f");
  const sx = wx + 34, cx = wx + 156;
  W.line([[cx, wy + 20], [cx, wy + 420]], "f");
  glyph.hash(W, sx + 14, wy + 34, 1.1);
  W.text(sx + 24, wy + 37, "general", 8.5, { weight: 500 });
  W.text(sx + 12, wy + 58, "CHAT", 7, { alpha: 0.5, weight: 500 });
  ["dev", "design", "music", "games"].forEach((c, i) => { glyph.hash(W, sx + 16, wy + 74 + i * 16 - 3, 0.9); W.text(sx + 26, wy + 74 + i * 16, c, 8, { alpha: 0.7 }); });
  W.text(sx + 12, wy + 148, "GAMES", 7, { alpha: 0.5, weight: 500 });
  ["Minecraft", "Counter-Strike", "Deadlock"].forEach((c, i) => { W.box(sx + 12, wy + 158 + i * 16, 7, 7, 1.5, "f"); W.text(sx + 26, wy + 164 + i * 16, c, 8, { alpha: 0.7 }); });
  W.box(sx + 6, wy + 214, cx - sx - 12, 96, 7, "f");
  W.text(sx + 14, wy + 230, "LOUNGE", 7, { alpha: 0.6, weight: 500 });
  W.text(cx - 26, wy + 230, "4", 7, { alpha: 0.7 });
  ["alex", "james", "sarah", "noah"].forEach((n, i) => { avatar(W, sx + 22, wy + 246 + i * 16, 5.5, n); W.text(sx + 32, wy + 249 + i * 16, n, 8, { alpha: 0.75 }); });
  W.box(sx + 6, wy + 318, cx - sx - 12, 40, 7, "f");
  W.text(sx + 14, wy + 334, "LATE NIGHT", 7, { alpha: 0.6, weight: 500 });
  // The call header: room, people, the four views, and that it is encrypted.
  glyph.speaker(W, cx + 16, wy + 36, 1.1, 1);
  W.text(cx + 26, wy + 40, "Lounge", 10, { weight: 500 });
  W.text(cx + 64, wy + 40, "4 people", 8, { alpha: 0.5 });
  const tabs = ["Voice", "Streams", "Music", "Sounds"], tx = cx + 120;
  W.box(tx, wy + 28, 176, 18, 9, "f");
  tabs.forEach((t, i) => { if (!i) W.box(tx + 2, wy + 30, 40, 14, 7, "d"); W.text(tx + 22 + i * 44, wy + 40, t, 7.5, { align: "center", alpha: i ? 0.55 : 0.95 }); });
  glyph.lock(W, 548, wy + 36, 1.1);
  W.text(556, wy + 40, "Encrypted", 8, { alpha: 0.8 });
  W.line([[cx, wy + 54], [wx + 820, wy + 54]], "f");
  // The four people.
  const people = ["noah", "alex", "sarah", "james"], tw = 70, th = 70, gap = 8, x0 = 172, ty = wy + 92;
  people.forEach((n, i) => {
    const x = x0 + i * (tw + gap);
    W.box(x, ty, tw, th, 7, n === "noah" ? "d" : "f");
    avatar(W, x + tw / 2, ty + 31, 15, n, n === "james");
    W.text(x + tw / 2, ty + 60, n, 8, { align: "center", alpha: 0.85 });
    if (n === "noah") { W.box(x + 5, ty + 5, 20, 11, 3, "d"); W.text(x + 15, ty + 13.5, "Live", 7, { align: "center", weight: 600 }); }
    if (n === "alex") { glyph.speaker(W, x + tw - 10, ty + 11, 0.85, 2); W.text(x + tw - 18, ty + 14, "140%", 7, { align: "right", alpha: 0.7 }); }
  });
  // The room's shared Spotify session.
  const my = wy + 238;
  W.box(x0, my, 304, 30, 7, "f");
  W.box(x0 + 6, my + 5, 20, 20, 3, "d");
  W.dot(x0 + 16, my + 15, 5, "f");
  W.text(x0 + 34, my + 13, "Afterimage", 8.5, { weight: 500 });
  W.text(x0 + 34, my + 24, "Mara North", 7.5, { alpha: 0.55 });
  W.text(x0 + 140, my + 19, "Next: Northline", 7.5, { alpha: 0.55 });
  glyph.speaker(W, x0 + 236, my + 15, 0.8, 1);
  W.line([[x0 + 246, my + 15], [x0 + 268, my + 15]], "d").line([[x0 + 268, my + 15], [x0 + 294, my + 15]], "f");
  W.dot(x0 + 268, my + 15, 2.6, "d");
  // Mute, deafen, share your screen, settings, disconnect.
  const by = wy + 296;
  [0, 1, 2, 3, 4].forEach((k) => W.dot(x0 + 108 + k * 22, by, 8, k === 4 ? "o" : "f"));
  const b = (k: number) => x0 + 108 + k * 22;
  W.box(b(0) - 1.6, by - 4.2, 3.2, 5.2, 1.6, "d").line([[b(0) - 3, by - 0.4], [b(0) - 3, by + 0.4], [b(0), by + 2.8], [b(0) + 3, by + 0.4], [b(0) + 3, by - 0.4]], "f");
  W.line(Array.from({ length: 9 }, (_, j) => { const a = Math.PI + (j / 8) * Math.PI; return [b(1) + 3.4 * Math.cos(a), by + 1 + 3.4 * Math.sin(a)] as [number, number]; }), "d").box(b(1) - 4, by + 0.6, 2, 3, 0.8, "d").box(b(1) + 2, by + 0.6, 2, 3, 0.8, "d");
  W.box(b(2) - 4, by - 3, 8, 5.5, 1, "d").line([[b(2) - 2, by + 4], [b(2) + 2, by + 4]], "f");
  W.dot(b(3), by, 2.2, "d").dot(b(3), by, 4, "f");
  W.line(Array.from({ length: 9 }, (_, j) => { const a = Math.PI * 1.15 + (j / 8) * Math.PI * 0.7; return [b(4) + 4 * Math.cos(a), by + 3 + 4 * Math.sin(a)] as [number, number]; }), "d");

  // In front: alex's volume, opened from his tile.
  const V = layer();
  const vx = x0 + (tw + gap) * 2 - 8 - 150, vy = ty + th + 6, vw = 150, vh = 46;
  V.box(vx, vy, vw, vh, 8, "o");
  V.text(vx + 12, vy + 16, "Volume for alex", 8, { weight: 500 });
  const s0 = vx + 12, s1 = vx + 104, k = s0 + (s1 - s0) * 0.7;
  V.line([[s0, vy + 32], [k, vy + 32]], "o").line([[k, vy + 32], [s1, vy + 32]], "f");
  V.dot(k, vy + 32, 4.2, "o");
  V.text(vx + vw - 12, vy + 35, "140%", 8, { mono: true, align: "right" });

  // In front, off the right edge: the quality noah sends his screen at.
  const Q = layer();
  const qx = 486, qy = wy + 70, qw = 170, qh = 150;
  Q.box(qx, qy, qw, qh, 9, "o");
  const opts = ["480p, 30 fps", "720p, 30 fps", "720p, 60 fps", "1080p, 30 fps", "1080p, 60 fps", "1080p, 144 fps"];
  opts.forEach((o, i) => {
    const y = qy + 18 + i * 17;
    if (o === "1080p, 60 fps") { Q.box(qx + 5, y - 11, qw - 10, 16, 5, "f"); glyph.check(Q, qx + 120, y - 3, 1.1); }
    Q.text(qx + 14, y, o, 8, { alpha: o === "1080p, 60 fps" ? 1 : 0.7 });
  });
  Q.text(qx + 14, qy + 124, "Lossless", 8, { alpha: 0.7 });
  Q.text(qx + 14, qy + 137, "1080p at up to 240 fps, 20 Mbps", 7, { alpha: 0.5 });

  const lines = compose([
    { layer: W },
    { layer: V, covers: [[vx - 3, vy - 3, vw + 6, vh + 6]] },
    { layer: Q, covers: [[qx - 3, qy - 3, qw + 6, qh + 6]] },
  ]);
  const callouts: Callout[] = [
    { from: [x0 + 3 * (tw + gap) + 10, ty + th - 2, 0], d: [-8, 20] }, // james speaking
    { from: [vx + 10, vy + vh - 4, 0], d: [-22, 28] }, // the volume popover
    { from: [qx + 40, qy + qh, 0], d: [14, 34] }, // the quality menu
  ];
  return { lines, proj: ([x, y]) => [x, y], callouts, frame: FRAME };
}
