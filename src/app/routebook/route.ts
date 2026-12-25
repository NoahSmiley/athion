import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

// athion.me/routebook: Quinn's Routebook, a Deadlock strategy board. Quinn's app is one
// self-contained HTML file, content/routebook/index.html, kept as Quinn made it (to update it,
// replace the file). This route puts Quinn's name on it and adds, in this order:
//   skin.css  Deadlock's look, with the game's lettering and art from public/routebook
//   shapes.js the city as shapes, traced from the game's pictures by scripts/routebook-trace.py
//   map.js    how the map, ink, heroes and waves are drawn, and how they move
//   touch.js  phones and fingers
//   live.js   the shared plans and everyone's cursors, through services/routebook
//   ui.js     tools, steps, the shelf of plans, pings, following, presenting
//
// Open without an account (PUBLIC_PATHS in src/proxy.ts), and kept out of search engines.
//
// It has its own Content-Security-Policy in place of the site's (src/proxy.ts leaves it to this
// route): only these scripts run, by their hashes, and the live session's socket is the only
// connection the page can make, so its script can't use a signed-in visitor's session elsewhere
// on athion.me. Pictures and fonts come only from this site.
const DIR = path.join(process.cwd(), "content/routebook");
const SOCKETS = process.env.ROUTEBOOK_SOCKETS ?? "wss://athion.me/ws/routebook wss://www.athion.me/ws/routebook";

async function build(): Promise<{ html: string; policy: string }> {
  // Browsers hash a script after turning CRLF into LF, so do the same here.
  const [app, skin, ...scripts] = await Promise.all(
    ["index.html", "skin.css", "shapes.js", "map.js", "touch.js", "live.js", "ui.js"].map(async (f) => (await readFile(path.join(DIR, f), "utf8")).replace(/\r\n?/g, "\n")),
  );
  const html = app
    .replace(/<title>[^<]*<\/title>/, '<title>Quinn\'s Routebook</title><link rel="icon" href="/routebook/eye.webp"><link rel="apple-touch-icon" href="/routebook/icon.png">')
    .replace("</span> ROUTEBOOK</b>", "</span> Quinn's Routebook</b>")
    .replace("</style>", () => `</style><style>${skin}</style>`)
    .replace(/<\/html>\s*$/, () => `${scripts.map((s) => `<script>${s}</script>`).join("")}</html>`);
  const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
    ([, code]) => `'sha256-${createHash("sha256").update(code).digest("base64")}'`,
  );
  const policy = [
    "default-src 'none'",
    `script-src ${hashes.join(" ")}`,
    "style-src 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src ${SOCKETS}`,
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
  return { html, policy };
}

let page: ReturnType<typeof build> | undefined;

export async function GET() {
  // The files only change with a deploy, which restarts the server.
  if (!page || process.env.NODE_ENV !== "production") page = build();
  const { html, policy } = await page;
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": policy,
      "cache-control": "private, no-cache",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
