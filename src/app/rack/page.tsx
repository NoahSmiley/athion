import type { Metadata } from "next";
import { RackPlan } from "@/components/rack/RackPlan";
import { Shell } from "@/components/oai/shell";

export const metadata: Metadata = {
  title: "Rack Plan",
  description: "3D rack elevation and cable schedule for the homelab UniFi upgrade.",
};

// The rack plan inside the member site's own header and footer, drawn in the
// site's black and white (rack.css, the 2026-12 block).
export default function RackPage() {
  return (
    <Shell>
      <div className="rack-page">
        <RackPlan />
      </div>
    </Shell>
  );
}
