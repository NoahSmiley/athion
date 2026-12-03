import type { Metadata } from "next";
import { Landing } from "@/components/door/landing";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ redirect?: string; reset?: string }> }) {
  const { redirect, reset } = await searchParams;
  return <Landing mode="signin" redirect={redirect ?? null} reset={reset === "1"} full={false} />;
}
