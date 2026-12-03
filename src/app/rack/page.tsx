import type { Metadata } from "next";
import { RackPlan } from "@/components/rack/RackPlan";
import { notFound } from "next/navigation";
import { Shell } from "@/components/oai/shell";
import { getCurrentUser } from "@/lib/auth/roles";

export const metadata: Metadata = {
  title: "Rack Plan",
  description: "3D rack elevation and cable schedule for the homelab UniFi upgrade.",
};

// The rack plan inside the member site's own header and footer, drawn in the
// site's black and white (rack.css, the 2026-12 block).
// The rack plan is the owner's working notebook (what's in the cart, which PC is
// whose), so only admins see it; members get the Homelab page.
export default async function RackPage() {
  const me = await getCurrentUser();
  if (me?.role !== "founder" && me?.role !== "admin") notFound();
  return (
    <Shell>
      <div className="rack-page">
        <RackPlan />
      </div>
    </Shell>
  );
}
