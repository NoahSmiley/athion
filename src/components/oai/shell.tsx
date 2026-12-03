import { Header } from "@/components/oai/header";
import { Footer } from "@/components/oai/footer";
import { getCurrentUser } from "@/lib/auth/roles";

// openai.com's page shell: fixed header, a top-gap wrapper sized from the
// header height, then <main> and the footer.
export async function Shell({ children, narrow = false }: { children: React.ReactNode; narrow?: boolean }) {
  const me = await getCurrentUser();
  const user = me ? { id: me.id, username: me.username, displayName: me.displayName, role: me.role } : null;
  const admin = me?.role === "founder" || me?.role === "admin";
  return (
    <div className="J89EvG_shell contents">
      <Header user={user} />
      <div className="[--page-top-gap:0px] [--page-top-space:calc(var(--sticky-top)+var(--page-top-gap))] md:[--page-top-gap:calc(var(--spacing)*12)] pt-(--page-top-space) [--sticky-top:var(--header-h)]">
        <main id="main" tabIndex={-1} className="@container relative z-1 outline-none">
          {narrow ? <div className="max-w-container"><div className="legacy-page">{children}</div></div> : children}
        </main>
        <Footer admin={admin} member={!!me} />
      </div>
    </div>
  );
}
