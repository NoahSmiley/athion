import type { Metadata, Viewport } from "next";
import { Landing } from "@/components/door/landing";


// Draw under the iPhone status bar and tint it with the sky.
export const viewport: Viewport = { themeColor: "#111c38", viewportFit: "cover" };

export const metadata: Metadata = {
  title: { absolute: "Athion" },
  description: "A small software house. Made with care, shared with few.",
  openGraph: { title: "Athion", description: "A small software house. Made with care, shared with few.", images: [{ url: "/opengraph-image.png", width: 1200, height: 630, alt: "Athion. Made with care. Shared with few." }] },
};

// What "/" shows anyone who isn't signed in (the proxy rewrites to it).
export default function WelcomePage() {
  return <Landing />;
}
