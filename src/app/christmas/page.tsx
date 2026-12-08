import type { Metadata } from "next";
import { AthionMark } from "@/components/brand/mark";
import { getCurrentUser } from "@/lib/auth/roles";
import { listItems } from "@/lib/christmas";
import { ListRows } from "./rows";
import { PresentFigure } from "./present-figure";

export const metadata: Metadata = {
  title: "Christmas list",
  description: "Noah's Christmas list.",
  robots: { index: false, follow: false },
  themeColor: "#000000",
};

export const dynamic = "force-dynamic";
export const revalidate = 0;

// athion.me/christmas: Noah's list for family, open without an account. Each item
// links to the store; anyone can mark one as theirs so nobody doubles up. Signed in
// as the founder, the page shows the same list with every claim hidden.
export default async function ChristmasPage() {
  const user = await getCurrentUser();
  const owner = user?.role === "founder";
  const items = await listItems(owner);

  return (
    <div className="xm">
      <header className="st-bar">
        <a href="https://athion.me" className="st-mark" aria-label="Athion">
          <AthionMark className="athion-mark" />
        </a>
        <span className="st-live">Christmas 2026</span>
      </header>

      <main className="xm-main">
        <div className="xm-copy">
          <h1 className="st-line xm-line">
            <span>Noah&apos;s Christmas list.</span>{" "}
            {owner ? "Your family sees this list, and can mark what they're getting. You never see who." : "Tap an item to see it in the store. Getting one? Mark it so nobody doubles up. Noah never sees it."}
          </h1>
          <ListRows items={items} owner={owner} />
        </div>
        <PresentFigure />
      </main>

      <footer className="st-foot">
        <span>© 2026 Athion</span>
      </footer>
    </div>
  );
}
