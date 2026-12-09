import { createHash, randomBytes } from "node:crypto";

// athion.me's Content-Security-Policy, on every page (src/proxy.ts sets it). A password typed into
// athion.me is the only key to the member's Flux messages, and any page can lead to the pages that
// take one with a client-side navigation, which keeps the policy of the page it started on; so every
// page has the policy. Pages run only the scripts Next.js itself puts on them (each carries the
// request's nonce; 'strict-dynamic' lets them load the rest of the app's chunks) and the one inline
// script the root layout has, by its hash. 'wasm-unsafe-eval' lets a page compile hash-wasm's
// Argon2id (lib/auth/kdf.ts), and nothing else: eval stays off. In development React needs eval
// for its error overlays. Every page is rendered per request (the root layout waits for one), so
// the nonce is always there.

/**
 * The root layout's inline script: keeps --document-width in step with the window, as openai.com
 * does (their grid, gutters and media widths are computed from it).
 */
export const DOCUMENT_WIDTH_SCRIPT = `(function(){var d=document.documentElement;function u(){d.style.setProperty('--document-width',d.clientWidth+'px')}u();addEventListener('resize',u)})()`;

const documentWidthHash = `'sha256-${createHash("sha256").update(DOCUMENT_WIDTH_SCRIPT).digest("base64")}'`;

export const newNonce = () => randomBytes(16).toString("base64");

export function contentSecurityPolicy(nonce: string, dev = process.env.NODE_ENV === "development"): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' ${documentWidthHash} 'strict-dynamic' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}`,
    // The rack plan (/rack) takes its type from Google Fonts; styles and fonts can't run script.
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: blob:",
    "font-src 'self' data: https://fonts.gstatic.com",
    // data: and blob: are the page's own bytes (the rack's 3D models carry their meshes as data: URIs).
    `connect-src 'self' data: blob:${dev ? " ws: wss:" : ""}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
