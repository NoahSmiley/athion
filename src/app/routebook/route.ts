import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

// athion.me/routebook: Quinn's Routebook, a Deadlock strategy board. It is one self-contained
// HTML file, served exactly as Quinn made it (content/routebook; to update it, replace the file).
// It lives outside public/ because the proxy doesn't check sign-in on paths with a file extension.
//
// It has its own Content-Security-Policy in place of the site's (src/proxy.ts leaves it to this
// route): only the file's own script runs, by its hash, and the page can't make any request.
// Boards are saved in the visitor's browser.
const FILE = path.join(process.cwd(), "content/routebook/index.html");

function policy(html: string): string {
  const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
    ([, code]) => `'sha256-${createHash("sha256").update(code).digest("base64")}'`,
  );
  return [
    "default-src 'none'",
    `script-src ${hashes.join(" ") || "'none'"}`,
    "style-src 'unsafe-inline'",
    "img-src data: blob:",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export async function GET() {
  // Browsers hash a script after turning CRLF into LF, so do the same here.
  const html = (await readFile(FILE, "utf8")).replace(/\r\n?/g, "\n");
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": policy(html),
      "cache-control": "private, no-cache",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
