import type { Metadata } from "next";
import { Landing } from "@/components/door/landing";

export const metadata: Metadata = {
  title: "An invitation to Athion",
  description: "You've been invited to Athion, a private library of music, film and books.",
  robots: { index: false },
  openGraph: { title: "An invitation to Athion", description: "A private library of music, film and books. By invitation only.", images: [{ url: "/opengraph-image.png", width: 1200, height: 630, alt: "Athion. By invitation only." }] },
};

// Invitation links land here as /signup?code=...; the door checks the code
// on arrival and opens straight onto the account form.
export default async function SignupPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  return <Landing mode="code" code={code?.trim() || undefined} full={false} />;
}
