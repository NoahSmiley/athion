import { redirect } from "next/navigation";
import { Shell } from "@/components/oai/shell";
import { getCurrentUser } from "@/lib/auth/roles";

// Everything in this group is for members. The proxy already sends visitors
// to the door; this catches a session whose account no longer exists.
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const me = await getCurrentUser();
  if (!me) redirect("/api/auth/reset-session");
  return <Shell>{children}</Shell>;
}
