import type { Metadata } from "next";
import { AthionMark } from "@/components/brand/mark";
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
// links to the best place to buy it, with the other places under it.
export default async function ChristmasPage() {
  const items = await listItems();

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
            <span>Noah&apos;s Christmas list.</span> Tap an item to see it in the store.
          </h1>
          <ListRows items={items} />
        </div>
        <PresentFigure />
      </main>

      <footer className="st-foot">
        <span>© 2026 Athion</span>
      </footer>
    </div>
  );
}
