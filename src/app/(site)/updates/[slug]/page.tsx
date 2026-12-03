import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Plot } from "@/components/plot/plot";
import { formatLongDate, updates } from "@/lib/work";

export const dynamicParams = false;

export function generateStaticParams() {
  return updates.map((u) => ({ slug: u.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const u = updates.find((x) => x.slug === slug);
  return u ? { title: u.title, description: u.dek } : {};
}

const btn = "transition duration-short ease-curve-a rounded-[2.5rem] text-nowrap min-h-8 inline-flex items-center justify-center gap-[0.3em] text-cta focus:outline outline-offset-2 h-[2.5rem] bg-primary-100 text-secondary-100 px-5 hover:bg-primary-80";

// An update, laid out like an openai.com post: date and product, the title, one
// line, the drawing, a few paragraphs, a way into the app, then the other updates.
export default async function UpdatePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const u = updates.find((x) => x.slug === slug);
  if (!u) notFound();
  const others = updates.filter((x) => x.slug !== u.slug);
  return (
    <article className="post mt-10">
      <header className="post-head">
        <p className="post-meta">
          <time dateTime={u.date}>{formatLongDate(u.date)}</time>
          <a href={`/${u.tag.toLowerCase()}`}>{u.tag}</a>
        </p>
        <h1 className="text-h1 text-balance">{u.title}</h1>
        <p className="post-dek text-balance">{u.dek}</p>
      </header>
      <div className="post-fig">
        <Plot ids={[u.fig]} numbers={[1]} className="product-sheet" />
      </div>
      <div className="post-body">
        {u.body.map((t, i) => (
          <p key={i}>{t}</p>
        ))}
        <p className="post-cta">
          <a className={btn} href={u.cta.href}>
            {u.cta.label}
          </a>
        </p>
      </div>
      <section className="post-more">
        <h2 className="text-h4">More updates</h2>
        <ul>
          {others.map((o) => (
            <li key={o.slug}>
              <a href={o.href}>
                <span className="post-more-title">{o.title}</span>
                <span className="post-more-meta">
                  {o.tag} · <time dateTime={o.date}>{formatLongDate(o.date)}</time>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}
