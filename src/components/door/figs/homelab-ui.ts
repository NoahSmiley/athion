// "What runs on it", drawn from the Proxmox web interface: the server view with one
// container per job, and in front the summary of the one that serves this site.
// Guest ids and names are the rack's own (pct list / qm list); the numbers in the
// summary are container 109's as read from the host. No addresses are shown.
import type { Callout, Fig } from "./geom";
import { compose, glyph, layer } from "./ui-line-kit";

const FRAME: [number, number, number, number] = [0, 0, 620, 349];

export function figUiContainers(): Fig {
  const W = layer();
  const wx = 18, wy = 28;
  W.box(wx, wy, 760, 420, 10, "o");
  // Top bar: product name and version, search, create buttons.
  W.text(wx + 14, wy + 18, "Proxmox", 10, { weight: 600 });
  W.text(wx + 62, wy + 18, "Virtual Environment 9.2.20", 8, { alpha: 0.6 });
  W.box(wx + 200, wy + 7, 130, 15, 4, "f");
  glyph.search(W, wx + 210, wy + 14, 0.9);
  W.text(wx + 220, wy + 18, "Search", 7.5, { alpha: 0.45 });
  W.box(wx + 470, wy + 6, 56, 17, 4, "f").text(wx + 498, wy + 18, "Create VM", 7.5, { align: "center", alpha: 0.75 });
  W.box(wx + 532, wy + 6, 56, 17, 4, "f").text(wx + 560, wy + 18, "Create CT", 7.5, { align: "center", alpha: 0.75 });
  W.line([[wx, wy + 29], [wx + 760, wy + 29]], "f");
  // Server view: the tree of guests.
  const tw = 150;
  W.line([[wx + tw, wy + 29], [wx + tw, wy + 420]], "f");
  W.text(wx + 12, wy + 46, "Server View", 8, { weight: 500 });
  glyph.chevron(W, wx + tw - 16, wy + 43, 0.9);
  W.line([[wx, wy + 54], [wx + tw, wy + 54]], "f");
  const row = (i: number) => wy + 70 + i * 16;
  const node = (i: number, indent: number, label: string, kind: "dc" | "node" | "vm" | "ct" | "disk", on = false) => {
    const x = wx + 10 + indent, y = row(i);
    if (on) W.box(wx + 4, y - 11, tw - 8, 15, 3, "d");
    if (kind === "dc") { W.box(x, y - 7, 9, 8, 1, "f"); W.line([[x + 2, y - 4], [x + 7, y - 4]], "f"); }
    if (kind === "node") { W.box(x, y - 8, 9, 9, 1.5, "f"); W.line([[x + 2, y - 2], [x + 7, y - 2]], "f"); }
    if (kind === "vm") { W.box(x, y - 8, 9, 6.5, 1, "f"); W.line([[x + 3, y], [x + 6, y]], "f"); }
    if (kind === "ct") { W.line([[x + 4.5, y - 8.5], [x + 9, y - 6], [x + 9, y - 1], [x + 4.5, y + 1.5], [x, y - 1], [x, y - 6], [x + 4.5, y - 8.5]], "f").line([[x, y - 6], [x + 4.5, y - 3.5], [x + 9, y - 6]], "f").line([[x + 4.5, y - 3.5], [x + 4.5, y + 1.5]], "f"); }
    if (kind === "disk") { W.box(x, y - 7, 9, 7, 1, "f"); W.dot(x + 6.5, y - 3.5, 1, "f"); }
    W.text(x + 14, y, label, 8, { alpha: on ? 1 : 0.72, weight: on ? 500 : 400 });
  };
  node(0, 0, "Datacenter", "dc");
  node(1, 10, "homelab", "node");
  node(2, 20, "100 (jellyfin)", "vm");
  node(3, 20, "105 (audiobookshelf)", "ct");
  node(4, 20, "107 (opendock-db)", "ct");
  node(5, 20, "108 (build)", "ct");
  node(6, 20, "109 (athion-web)", "ct", true);
  node(7, 20, "111 (prime-web)", "ct");
  node(8, 20, "114 (git)", "ct");
  node(9, 20, "local (homelab)", "disk");
  node(10, 20, "local-lvm (homelab)", "disk");
  // The container's page: title, actions, its own menu, and its graphs behind.
  const cx = wx + tw;
  W.text(cx + 12, wy + 46, "Container 109 (athion-web) on node 'homelab'", 8.5, { weight: 500 });
  ["Start", "Shutdown", "Console", "More"].forEach((b, i) => { const x = cx + 268 + i * 50; W.box(x, wy + 36, 44, 15, 4, "f"); W.text(x + 22, wy + 46.5, b, 7.5, { align: "center", alpha: 0.7 }); });
  W.line([[cx, wy + 58], [wx + 760, wy + 58]], "f");
  const mw = 84;
  W.line([[cx + mw, wy + 58], [cx + mw, wy + 420]], "f");
  ["Summary", "Console", "Resources", "Network", "DNS", "Options", "Task History", "Backup", "Replication", "Snapshots", "Firewall", "Permissions"].forEach((m, i) => {
    const y = wy + 76 + i * 16;
    if (!i) W.box(cx + 4, y - 11, mw - 8, 15, 3, "d");
    W.text(cx + 12, y, m, 8, { alpha: i ? 0.68 : 1, weight: i ? 400 : 500 });
  });
  // The page's CPU graph, mostly behind the summary, its line showing below it.
  const gx = cx + mw + 14, gy = wy + 236;
  W.box(gx, gy, 520, 140, 5, "f");
  const pts: [number, number][] = [];
  for (let k = 0; k <= 80; k++) pts.push([gx + 10 + k * 6.2, gy + 76 - 2 - 2.4 * Math.abs(Math.sin(k * 0.7)) - (k % 13 === 0 ? 10 : 0)]);
  W.line(pts, "d").line([[gx + 10, gy + 78], [gx + 510, gy + 78]], "f");

  // In front: the summary of container 109.
  const S = layer();
  const px = cx + mw + 30, py = wy + 74, pw = 300, ph = 214;
  S.box(px, py, pw, ph, 8, "o");
  S.text(px + 14, py + 20, "athion-web (Uptime: 24 days 16:58:27)", 9, { weight: 500 });
  S.line([[px, py + 30], [px + pw, py + 30]], "f");
  const kv = (y: number, k: string, v: string) => { S.text(px + 14, y, k, 8, { alpha: 0.6 }); S.text(px + 120, y, v, 8, {}); };
  kv(py + 48, "Status", "running");
  kv(py + 64, "HA State", "none");
  kv(py + 80, "Node", "homelab");
  S.line([[px + 14, py + 90], [px + pw - 14, py + 90]], "f");
  const bar = (y: number, k: string, v: string, pct: number) => {
    S.text(px + 14, y, k, 8, { alpha: 0.6 });
    S.text(px + pw - 14, y, v, 8, { align: "right" });
    S.box(px + 14, y + 6, pw - 28, 5, 2.5, "f");
    if (pct > 0.004) S.box(px + 14, y + 6, Math.max(5, (pw - 28) * pct), 5, 2.5, "d");
  };
  bar(py + 108, "CPU usage", "0.00% of 2 CPU(s)", 0);
  bar(py + 134, "Memory usage", "9.43% (193.05 MiB of 2.00 GiB)", 0.0943);
  bar(py + 160, "SWAP usage", "0.33% (1.71 MiB of 512.00 MiB)", 0.0033);
  bar(py + 186, "Bootdisk size", "9.66% (3.79 GiB of 39.20 GiB)", 0.0966);

  const lines = compose([{ layer: W }, { layer: S, covers: [[px - 3, py - 3, pw + 6, ph + 6]] }]);
  const callouts: Callout[] = [
    { from: [wx + tw - 12, row(6) - 4, 0], d: [-36, 40] }, // the container serving this site
    { from: [px + pw, py + 40, 0], d: [14, 16] }, // its summary
    { from: [px + pw - 2, py + 142, 0], d: [14, 26] }, // memory in use
  ];
  return { lines, proj: ([x, y]) => [x, y], callouts, frame: FRAME };
}
