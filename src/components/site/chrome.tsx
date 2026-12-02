import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { getCurrentUser } from "@/lib/auth/roles";

// Header and footer around every page. The user is resolved on the server so
// the header renders signed-in on the first paint instead of snapping over.
export async function SiteChrome({ children, narrow = false }: { children: React.ReactNode; narrow?: boolean }) {
  const me = await getCurrentUser();
  const initialUser = me
    ? { id: me.id, username: me.username, displayName: me.displayName, role: me.role }
    : null;
  return (
    <>
      <Navbar initialUser={initialUser} />
      <main className={narrow ? "site-main site-main-narrow" : "site-main"}>{children}</main>
      <Footer />
    </>
  );
}
