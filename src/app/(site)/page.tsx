import { Hero } from "@/components/oai/hero";
import { Cta, Featured, NewsGrid, Rail, type Card } from "@/components/oai/blocks";
import { getProject, projects, updates } from "@/lib/work";
import { pages } from "@/lib/pages";
import type { FigId } from "@/components/plot/registry";
import { getCurrentUser } from "@/lib/auth/roles";

// openai.com's homepage, block for block: hero, pinned featured tile with
// side stories, "Recent news" rows, a three-up rail, then the CTA box. Every
// picture is a patent drawing, plotted by a pen as it comes into view.
// One drawing per story, in the order of updates in lib/work.ts.
const NEWS: FigId[] = ["badge", "archive", "accounts", "pageTurn", "direct", "desktops"];
export default async function HomePage() {
  const me = await getCurrentUser();
  const admin = me?.role === "founder" || me?.role === "admin";
  const volumes = getProject("volumes")!;
  const main: Card = {
    href: "/volumes",
    title: volumes.headline,
    tag: volumes.kind,
    date: volumes.updated,
    extra: "Invite only",
    fig: { ids: [pages.volumes.card] },
  };
  const side: Card[] = projects
    .filter((p) => p.slug !== "volumes")
    .map((p, i) => ({
      href: `/${p.slug}`,
      title: p.headline,
      tag: p.kind,
      date: p.updated,
      more: i === 0 ? "See how it works" : undefined,
      fig: { ids: [pages[p.slug].card] },
    }));
  const news: Card[] = updates.map((u, i) => ({ href: u.href, title: u.title, tag: u.tag, date: u.date, fig: { ids: [NEWS[i % NEWS.length]], bare: true } }));
  const inside: Card[] = [
    { href: "/volumes#music", title: "Bit-perfect playback on the desktop", tag: "Desktop", fig: { ids: ["dac"] } },
    { href: "/volumes#music", title: "Your Spotify playlists next to the library", tag: "Music", fig: { ids: ["spotify"] } },
    { href: "/volumes#audiobooks", title: "Audiobooks, books and radio on one shelf", tag: "Books", fig: { ids: ["shelf"] } },
  ];

  return (
    <article className="flex min-w-0 flex-col gap-20 @md:gap-30" data-full-grid-content="false">
      <Hero />
      <Featured main={main} side={side} />
      <NewsGrid title="Latest" items={news} />
      <Rail title="Inside Volumes" href="/volumes" link="View all" items={inside} />
      {admin && <Cta title="Know someone who should be here?" action="Issue an invitation" href="/invites" />}
    </article>
  );
}
