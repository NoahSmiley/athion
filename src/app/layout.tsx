import type { Metadata, Viewport } from "next";
import "./vendor/openai.css";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://athion.me"),
  title: {
    default: "Athion",
    template: "%s | Athion",
  },
  description: "A private library of music, film and books. By invitation only.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

// openai.com sets these on <html> and keeps --document-width in step with the
// window; their grid, gutters and media widths are computed from it.
const documentWidth = `(function(){var d=document.documentElement;function u(){d.style.setProperty('--document-width',d.clientWidth+'px')}u();addEventListener('resize',u)})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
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
