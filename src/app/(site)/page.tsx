import { Hero } from "@/components/oai/hero";
import { Cta, Featured, NewsGrid, Rail, type Card } from "@/components/oai/blocks";
import { getProject, projects, updates } from "@/lib/work";
import { art } from "@/lib/art";
import { getCurrentUser } from "@/lib/auth/roles";

// openai.com's homepage, block for block: hero, pinned featured tile with
// side stories, "Recent news" rows, a three-up rail, then the CTA box.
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
    media: art.volumesFeature,
    mobileMedia: art.volumesFeatureTall,
  };
  const side: Card[] = projects
    .filter((p) => p.slug !== "volumes")
    .map((p, i) => ({
      href: `/${p.slug}`,
      title: p.headline,
      tag: p.kind,
      date: p.updated,
      more: i === 0 ? "See how it works" : undefined,
      media: art.cards[p.slug],
    }));
  const news: Card[] = updates.map((u, i) => ({ href: u.href, title: u.title, tag: u.tag, date: u.date, media: art.news[i] }));
  const inside: Card[] = [
    { href: "/volumes#music", title: "Lossless music that shows you what you are hearing", tag: "Music", media: art.inside[0] },
    { href: "/volumes#audiobooks", title: "Audiobooks, and 1,615 nights of late-night radio", tag: "Audiobooks", media: art.inside[1] },
    { href: "/volumes#read-along", title: "Books that turn their own pages while the narrator reads", tag: "Books", media: art.inside[2] },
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
