import type { Metadata, Viewport } from "next";
import { Landing } from "@/components/door/landing";

// Draw under the iPhone status bar and tint it with the sky.
export const viewport: Viewport = { themeColor: "#111c38", viewportFit: "cover" };

export const metadata: Metadata = {
  title: "An invitation to Athion",
  description: "You've been invited to Athion.",
  robots: { index: false },
  openGraph: { title: "An invitation to Athion", description: "A small software house. Made with care, shared with few.", images: [{ url: "/opengraph-image.png", width: 1200, height: 630, alt: "Athion. Made with care. Shared with few." }] },
};

// Invitation links land here as /signup?code=...; the door checks the code
// on arrival and opens straight onto the account form.
export default async function SignupPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  return <Landing mode="code" code={code?.trim() || undefined} full={false} />;
}
