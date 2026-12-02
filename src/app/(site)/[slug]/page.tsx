import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Contents, ShareButton } from "@/components/site/article-tools";
import { GridCard, SectionHead } from "@/components/site/cards";
import { ArrowUpRight } from "@/components/site/icons";
import { Media } from "@/components/site/media";
import { formatLongDate, getProject, projects, type Figure } from "@/lib/work";

export const dynamicParams = false;

export function generateStaticParams() {
  return projects.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const project = getProject(slug);
  if (!project) return {};
  return {
    title: project.name,
    description: project.lede,
    openGraph: {
      title: `${project.name} | Athion`,
      description: project.lede,
      images: [{ url: `${project.cover.src}.webp`, width: Math.min(1600, project.cover.w), height: Math.round((Math.min(1600, project.cover.w) / project.cover.w) * project.cover.h) }],
    },
  };
}

function FigureBlock({ figure }: { figure: Figure }) {
  if (figure.layout === "pair") {
    return (
      <div className="article-figure article-pair">
        {figure.items.map((item) => (
          <figure key={item.src}>
            <div className="ratio ratio-square">
              <Media media={item} sizes="(min-width: 768px) 318px, 50vw" />
            </div>
            {item.caption && <figcaption>{item.caption}</figcaption>}
          </figure>
        ))}
      </div>
    );
  }
  const item = figure.items[0];
  return (
    <figure className="article-figure">
      <div className="ratio" style={{ aspectRatio: `${item.w} / ${item.h}` }}>
        <Media media={item} sizes="(min-width: 768px) 676px, 100vw" />
      </div>
      {item.caption && <figcaption>{item.caption}</figcaption>}
    </figure>
  );
}

export default async function ProjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const project = getProject(slug);
  if (!project) notFound();

  const toc = [...project.sections.map((s) => ({ id: s.id, heading: s.heading })), { id: "facts", heading: "Facts" }];
  const others = projects.filter((p) => p.slug !== project.slug);

  return (
    <article className="article">
      <header className="article-head">
        <p className="article-meta">
          <time dateTime={project.updated}>{formatLongDate(project.updated)}</time>
          <span>{project.kind}</span>
          <span>{project.status}</span>
        </p>
        <h1 className="t-h1">{project.name}</h1>
        <p className="article-lede">{project.lede}</p>
      </header>

      <div className="article-bar">
        {project.action ? (
          project.action.external ? (
            <a href={project.action.href} className="article-action">
              {project.action.label} <ArrowUpRight />
            </a>
          ) : (
            <Link href={project.action.href} className="article-action">
              {project.action.label}
            </Link>
          )
        ) : (
          <span className="article-action article-action-static">{project.status}</span>
        )}
        <ShareButton />
      </div>

      <div className="article-hero">
        <div className={project.cover.fit === "icon" ? "ratio ratio-wide" : "ratio"} style={project.cover.fit === "icon" ? undefined : { aspectRatio: `${project.cover.w} / ${project.cover.h}` }}>
          <Media media={project.cover} sizes="(min-width: 1024px) 909px, 100vw" priority />
        </div>
      </div>

      <div className="article-body">
        <Contents items={toc} />
        <div className="article-prose">
          {project.sections.map((section) => (
            <section key={section.id} id={section.id} className="article-section">
              <h2 className="t-h3">{section.heading}</h2>
              {section.body.map((para) => (
                <p key={para.slice(0, 40)}>{para}</p>
              ))}
              {section.figure && <FigureBlock figure={section.figure} />}
            </section>
          ))}

          <section id="facts" className="article-section">
            <h2 className="t-h3">Facts</h2>
            <dl className="facts">
              {project.facts.map((fact) => (
                <div key={fact.label} className="facts-row">
                  <dt>{fact.label}</dt>
                  <dd>
                    {fact.href ? (
                      <a href={fact.href} className="facts-link">
                        {fact.value}
                        {fact.href.startsWith("http") && <ArrowUpRight />}
                      </a>
                    ) : (
                      fact.value
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>

      <section className="home-section article-more" aria-label="More from Athion">
        <SectionHead title="Keep exploring" href="/" linkLabel="All projects" />
        <div className="card-grid">
          {others.map((p) => (
            <GridCard key={p.slug} href={`/${p.slug}`} media={p.card ?? p.cover} title={p.headline} tag={p.kind} date={p.updated} />
          ))}
        </div>
      </section>
    </article>
  );
}
