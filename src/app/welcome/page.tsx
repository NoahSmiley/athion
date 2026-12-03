import type { Metadata } from "next";
import { Landing } from "@/components/door/landing";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Athion" },
  description: "A private library of music, film and books. By invitation only.",
  openGraph: { title: "Athion", description: "A private library of music, film and books. By invitation only.", images: [{ url: "/opengraph-image.png", width: 1200, height: 630, alt: "Athion. By invitation only." }] },
};

// What "/" shows anyone who isn't signed in (the proxy rewrites to it).
export default function WelcomePage() {
  return <Landing />;
}
