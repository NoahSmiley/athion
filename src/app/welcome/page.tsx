import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { Landing } from "@/components/door/landing";


// Draw under the iPhone status bar and tint it with the sky.
export const viewport: Viewport = { themeColor: "#000000", viewportFit: "cover" };

export const metadata: Metadata = {
  title: { absolute: "Athion" },
  description: "Private software for everyday life.",
  openGraph: { title: "Athion", description: "Private software for everyday life.", images: [{ url: "/opengraph-image.png", width: 1200, height: 630, alt: "Athion" }] },
};

// What "/" shows anyone who isn't signed in (the proxy rewrites to it). Rendered per request: the
// door takes passwords, so the page gets the proxy's nonce-based Content-Security-Policy.
export default async function WelcomePage() {
  await connection();
  return <Landing />;
}
