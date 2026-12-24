import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

// athion.me/routebook: Quinn's Routebook, a Deadlock strategy board. Quinn's app is one
// self-contained HTML file, content/routebook/index.html, kept as Quinn made it (to update it,
// replace the file). This route puts Quinn's name on it and adds touch.js, a layout and controls for
// phones, and live.js, the shared board, which talks to services/routebook.
//
// Open without an account (PUBLIC_PATHS in src/proxy.ts), and kept out of search engines.
//
// It has its own Content-Security-Policy in place of the site's (src/proxy.ts leaves it to this
// route): only these scripts run, by their hashes, and the live session's socket is the only
// connection the page can make, so its script can't use a signed-in visitor's session elsewhere
// on athion.me.
const DIR = path.join(process.cwd(), "content/routebook");
const SOCKETS = process.env.ROUTEBOOK_SOCKETS ?? "wss://athion.me/ws/routebook wss://www.athion.me/ws/routebook";

async function build(): Promise<{ html: string; policy: string }> {
  // Browsers hash a script after turning CRLF into LF, so do the same here.
  const [app, touch, live] = await Promise.all(
    ["index.html", "touch.js", "live.js"].map(async (f) => (await readFile(path.join(DIR, f), "utf8")).replace(/\r\n?/g, "\n")),
  );
  const html = app
    .replace(/<title>[^<]*<\/title>/, "<title>Quinn's Routebook</title>")
    .replace("</span> ROUTEBOOK</b>", "</span> QUINN'S ROUTEBOOK</b>")
    .replace(/<\/html>\s*$/, () => `<script>${touch}</script><script>${live}</script></html>`);
  const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
    ([, code]) => `'sha256-${createHash("sha256").update(code).digest("base64")}'`,
  );
  const policy = [
    "default-src 'none'",
    `script-src ${hashes.join(" ")}`,
    "style-src 'unsafe-inline'",
    "img-src data: blob:",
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
