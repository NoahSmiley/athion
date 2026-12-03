import type { Metadata, Viewport } from "next";
import { Landing } from "@/components/door/landing";

// Draw under the iPhone status bar and tint it with the sky.
export const viewport: Viewport = { themeColor: "#111c38", viewportFit: "cover" };

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ redirect?: string; reset?: string }> }) {
  const { redirect, reset } = await searchParams;
  return <Landing mode="signin" redirect={redirect ?? null} reset={reset === "1"} full={false} />;
}
