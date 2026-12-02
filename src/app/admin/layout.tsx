import { redirect } from "next/navigation";
import { getAdminUser } from "@/lib/auth/roles";
import { Shell } from "@/components/oai/shell";
import { AdminNav } from "./admin-nav";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await getAdminUser();
  // Authentication is handled by the proxy; authorization remains server-side.
  if (!admin) redirect("/");

  return (
    <Shell narrow>
      <div className="admin-page">
        <AdminNav />
        {children}
      </div>
    </Shell>
  );
}
