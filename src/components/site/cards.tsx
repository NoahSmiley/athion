import Link from "next/link";
import type { Media as MediaT, Project, Update } from "@/lib/work";
import { formatDate } from "@/lib/work";
import { Media } from "@/components/site/media";
import { ChevronRight } from "@/components/site/icons";

function Meta({ tag, date, extra }: { tag: string; date?: string; extra?: string }) {
  return (
    <p className="card-meta">
      <span>{tag}</span>
      {date && <time dateTime={date}>{formatDate(date)}</time>}
      {extra && <span className="card-meta-dim">{extra}</span>}
    </p>
  );
}

export function SectionHead({ title, href, linkLabel = "View all" }: { title: string; href?: string; linkLabel?: string }) {
  return (
    <div className="section-head">
      <h2 className="t-h4">{title}</h2>
      {href && (
        <Link href={href} className="section-head-link">
          {linkLabel}
        </Link>
      )}
    </div>
  );
}

// The big 16:9 tile at the top of openai.com.
export function FeatureCard({ project }: { project: Project }) {
  return (
    <Link href={`/${project.slug}`} className="feature-card">
      <div className="ratio ratio-feature">
        <Media media={project.cover} sizes="(min-width: 1024px) 70vw, 100vw" priority />
      </div>
      <div className="feature-card-text">
        <h2 className="t-h2">{project.headline}</h2>
        <Meta tag={project.kind} date={project.updated} extra={project.status} />
      </div>
    </Link>
  );
}

// The square stories down the right of the featured tile.
export function SideCard({ project, linkLabel }: { project: Project; linkLabel?: string }) {
  const media: MediaT = project.card ?? project.cover;
  return (
    <Link href={`/${project.slug}`} className="side-card">
      <div className="ratio ratio-square">
        <Media media={media} sizes="(min-width: 1024px) 24vw, 100vw" />
      </div>
      <h3 className="t-h5">{project.headline}</h3>
      <Meta tag={project.kind} date={project.updated} />
      {linkLabel && (
        <span className="card-more">
          {linkLabel} <ChevronRight />
        </span>
      )}
    </Link>
  );
}

// "Recent news": a square thumbnail with the headline beside it.
export function RowCard({ update }: { update: Update }) {
  return (
    <Link href={update.href} className="row-card">
      <div className="ratio ratio-square row-card-thumb">
        <Media media={update.media} sizes="185px" />
      </div>
      <div className="row-card-text">
        <h3 className="t-h5">{update.title}</h3>
        <Meta tag={update.tag} date={update.date} />
      </div>
    </Link>
  );
}

// "Stories" and "Latest research": square image, headline, tag.
export function GridCard({ href, media, title, tag, date }: { href: string; media: MediaT; title: string; tag: string; date?: string }) {
  return (
    <Link href={href} className="grid-card">
      <div className="ratio ratio-square">
        <Media media={media} sizes="(min-width: 1024px) 31vw, 85vw" />
      </div>
      <h3 className="t-h5">{title}</h3>
      <Meta tag={tag} date={date} />
    </Link>
  );
}
