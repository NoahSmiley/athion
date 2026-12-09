import { createHash, randomBytes } from "node:crypto";

// The Content-Security-Policy of the pages where a password is typed (src/proxy.ts sets it).
// A password there is the only key to the member's Flux messages, so those pages run only the
// scripts Next.js itself puts on them (each carries the request's nonce; 'strict-dynamic' lets
// them load the rest of the app's chunks) and the one inline script the root layout has, by its
// hash. 'wasm-unsafe-eval' lets the page compile hash-wasm's Argon2id (lib/auth/kdf.ts), and
// nothing else: eval stays off. In development React needs eval for its error overlays.

/**
 * The root layout's inline script: keeps --document-width in step with the window, as openai.com
 * does (their grid, gutters and media widths are computed from it).
 */
export const DOCUMENT_WIDTH_SCRIPT = `(function(){var d=document.documentElement;function u(){d.style.setProperty('--document-width',d.clientWidth+'px')}u();addEventListener('resize',u)})()`;

const documentWidthHash = `'sha256-${createHash("sha256").update(DOCUMENT_WIDTH_SCRIPT).digest("base64")}'`;

/** Pages that take a password (signed out, "/" is /welcome). */
export const PASSWORD_PAGES = new Set(["/welcome", "/login", "/signup", "/reset-password", "/settings", "/auth/password", "/auth/ide-login"]);

export const newNonce = () => randomBytes(16).toString("base64");

export function passwordPageCsp(nonce: string, dev = process.env.NODE_ENV === "development"): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' ${documentWidthHash} 'strict-dynamic' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${dev ? " ws: wss:" : ""}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
