import { Shell } from "@/components/oai/shell";

// Account and policy pages: same shell, one readable column.
export default function MainLayout({ children }: { children: React.ReactNode }) {
  return <Shell narrow>{children}</Shell>;
}
