import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import "./vendor/openai.css";
import "./globals.css";
import { DOCUMENT_WIDTH_SCRIPT } from "@/lib/csp";

export const metadata: Metadata = {
  metadataBase: new URL("https://athion.me"),
  title: {
    default: "Athion",
    template: "%s | Athion",
  },
  description: "Private software for everyday life.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

// openai.com sets these on <html> and keeps --document-width in step with the
// window; their grid, gutters and media widths are computed from it. The script is
// allowed by its hash in athion.me's Content-Security-Policy (lib/csp.ts).
const documentWidth = DOCUMENT_WIDTH_SCRIPT;

// Every page is rendered per request, so each carries its request's CSP nonce: a page built ahead
// of time would have none, and the policy would block its scripts.
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection();
  return (
    <html
      lang="en-US"
      dir="ltr"
      suppressHydrationWarning
      style={{
        "--document-width": "1440px",
        "--nav-width": "200px",
        "--content-width": "calc(var(--document-width) - var(--nav-width))",
        "--gutter-size": "max(20px, calc((var(--document-width) - 68rem) / 2))",
        "--media-gutter-size": "max(20px, calc((var(--document-width) - 1728px) / 2))",
      } as React.CSSProperties}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: documentWidth }} />
      </head>
      <body className="text-p1 text-primary-100 bg-background">{children}</body>
    </html>
  );
}
