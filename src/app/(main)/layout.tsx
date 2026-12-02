import { SiteChrome } from "@/components/site/chrome";

// Account, policy and admin-adjacent pages: same chrome, one readable column.
export default function MainLayout({ children }: { children: React.ReactNode }) {
  return <SiteChrome narrow>{children}</SiteChrome>;
}
