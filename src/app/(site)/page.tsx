import Link from "next/link";
import { HeroSearch } from "@/components/site/hero-search";
import { FeatureCard, GridCard, RowCard, SectionHead, SideCard } from "@/components/site/cards";
import { getProject, projects, updates } from "@/lib/work";

const inside = [
  {
    href: "/volumes#music",
    title: "Lossless music that shows you what you are hearing",
    tag: "Music",
    media: { src: "/work/volumes/iphone-nowplaying", alt: "The Volumes player on iPhone", w: 660, h: 1434, fit: "device" as const },
  },
  {
    href: "/volumes#audiobooks",
    title: "Audiobooks, and 1,615 nights of late-night radio",
    tag: "Audiobooks",
    media: { src: "/work/volumes/iphone-bookplayer", alt: "The Volumes audiobook player on iPhone", w: 660, h: 1434, fit: "device" as const },
  },
  {
    href: "/volumes#read-along",
    title: "Books that turn their own pages while the narrator reads",
    tag: "Books",
    media: { src: "/work/volumes/ipad-reader", alt: "The Volumes reader on iPad", w: 1032, h: 1376, fit: "device" as const },
  },
];

export default function HomePage() {
  const feature = getProject("volumes")!;
  const side = projects.filter((p) => p.slug !== "volumes");

  return (
    <div className="home">
      <HeroSearch />

      <section className="feature-grid" aria-label="Featured">
        <div className="feature-main">
          <FeatureCard project={feature} />
        </div>
        <div className="feature-side">
          {side.map((p, i) => (
            <SideCard key={p.slug} project={p} linkLabel={i === 0 ? "Open the project" : undefined} />
          ))}
        </div>
      </section>

      <section className="home-section" aria-labelledby="latest">
        <SectionHead title="Latest" />
        <div className="row-grid" id="latest">
          {updates.map((u) => (
            <RowCard key={`${u.date}-${u.title}`} update={u} />
          ))}
        </div>
      </section>

      <section className="home-section" aria-label="Inside Volumes">
        <SectionHead title="Inside Volumes" href="/volumes" linkLabel="View all" />
        <div className="card-grid">
          {inside.map((c) => (
            <GridCard key={c.href} href={c.href} media={c.media} title={c.title} tag={c.tag} />
          ))}
        </div>
      </section>

      <section className="home-section">
        <div className="cta-box">
          <div className="cta-inner">
            <h2 className="t-h2">Have an access code?</h2>
            <p className="cta-text">Athion accounts are invite only. One account signs in to Volumes, Prime and this site.</p>
            <div className="cta-actions">
              <Link href="/signup" className="pill pill-fill pill-40">Create account</Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
