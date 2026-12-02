import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticleToc, Share } from "@/components/oai/article-client";
import { Rail, type Card } from "@/components/oai/blocks";
import { OImg } from "@/components/oai/frame";
import { ArrowOut, Chevron } from "@/components/oai/icons";
import { art } from "@/lib/art";
import { formatLongDate, getProject, projects, type Media } from "@/lib/work";

export const dynamicParams = false;

export function generateStaticParams() {
  return projects.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = getProject(slug);
  if (!p) return {};
  return {
    title: p.name,
    description: p.lede,
    openGraph: { title: `${p.name} | Athion`, description: p.lede, images: [{ url: `${p.cover.src}.webp` }] },
  };
}

// Grid and column strings from openai.com's article template.
const grid = "toc-visible:md:grid-cols-10 grid grid-cols-12 gap-x-(--grid-gap) [--grid-gap:8px] md:[--grid-gap:16px] lg:[--grid-gap:24px]";
const prose = "col-span-full toc-visible:@md:col-start-2 @md:col-span-6 @md:col-start-4";
const scrollMt = "scroll-mt-[calc(var(--page-top-space,var(--header-h))+var(--toc-button-h)+var(--anchor-scroll-clearance))]";
const meta = "transition ease-curve-a duration-250 text-meta text-primary-60 hover:text-primary-100";

function Para({ text, first }: { text: string; first?: boolean }) {
  return (
    <div className={`${prose} max-w-none min-w-0 in-[:where(li)]:contents not-first:mt-6`}>
      <p className="mb-(--prose-body-margin-bottom,--spacing(6)) last:mb-0">
        <span>{text}</span>
      </p>
    </div>
  );
}

function Heading({ id, text }: { id: string; text: string }) {
  return (
    <div className={`${prose} max-w-none min-w-0 in-[:where(li)]:contents not-first:mt-16`}>
      <div className={`max-w-container @container w-full ${grid} toc-content-heading ${scrollMt}`} id={id}>
        <div className={`full-grid-content:@md:col-span-full full-grid-content:@md:col-start-1 max-w-none ${prose}`}>
          <h2 className={`text-h3 ${scrollMt}`}>
            <span>{text}</span>
          </h2>
        </div>
      </div>
    </div>
  );
}

function MediaBox({ m, sizes }: { m: Media; sizes: string }) {
  const ratio = `${m.w}/${m.h}`;
  return (
    <div className="w-full mx-auto transition-opacity duration-medium ease-curve-c max-w-container-desktop relative min-h-0">
      <div className="relative min-h-0 w-full" style={{ aspectRatio: ratio }}>
        <div className="@container w-full">
          <div className="relative w-full toc-collision-target rounded-md bg-background" style={{ aspectRatio: ratio }}>
            <div className="">
              <div className="group relative flex size-full overflow-hidden outline-none rounded-md bg-background" style={{ aspectRatio: ratio }}>
                <OImg m={m} sizes={sizes} />
              </div>
            </div>
          </div>
        </div>
      </div>
      {m.caption && (
        <div className={`max-w-container @container w-full ${grid} multi-columns:flex multi-columns:px-0 relative mt-3 w-full`}>
          <div className={`${prose} max-w-none`}>
            <div className="flex w-full items-end justify-between">
              <div className="grow">
                <div className="text-copy-secondary text-caption text-pretty line-clamp-2">
                  <div className="prose prose-caption my-0! max-w-none">
                    <p className="mb-(--prose-body-margin-bottom,--spacing(6)) last:mb-0">
                      <span>{m.caption}</span>
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FigureBlock({ items }: { items: Media[] }) {
  return (
    <div className="group col-span-full not-first:mt-16 not-last:mb-16">
      <figure className={`max-w-container @container w-full ${grid} ${scrollMt}`}>
        <div className={`col-span-full flex min-h-0 flex-col gap-6 ${prose}`}>
          <div
            className={`flex min-h-0 w-full min-w-0 flex-col gap-6 @sm:flex-row @sm:gap-x-10 ${items.length > 1 ? "items-start" : "items-center"}`}
          >
            {items.map((m) => (
              <MediaBox key={m.src} m={m} sizes={items.length > 1 ? "(min-width: 768px) 25vw, 100vw" : "(min-width: 768px) 50vw, 100vw"} />
            ))}
          </div>
        </div>
      </figure>
    </div>
  );
}

export default async function ProjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = getProject(slug);
  if (!p) notFound();

  const [intro, ...rest] = p.sections;
  const toc = rest.map((s) => ({ id: s.id, heading: s.heading }));
  const words = p.name.split(" ");
  let letter = 0;

  const others: Card[] = projects
    .filter((o) => o.slug !== p.slug)
    .map((o) => ({ href: `/${o.slug}`, title: o.headline, tag: o.kind, date: o.updated, media: o.slug === "volumes" ? art.volumesCard : art.cards[o.slug] }));

  const external = p.action?.external;

  return (
    <article className="flex min-w-0 flex-col gap-12 @md:gap-16 mt-10">
      <div>
        <div className="ZKn7Gq_frame" data-flare-hero="true">
          <div className="max-w-container @container w-full">
            <div data-section-header="true" className={`@container w-full multi-columns:px-0 @md:shaded-container:px-0! ${grid}`}>
              <div className="col-span-full col-span-full toc-visible:@md:col-span-8 toc-visible:@md:col-start-1 @md:col-span-10 @md:col-start-2 @lg:col-span-8 @lg:col-start-3">
                <div className="relative flex flex-col items-center text-center">
                  <div data-article-hero-copy-region="meta" className="mb-8 flex flex-wrap gap-4 justify-center">
                    <p className="text-meta text-primary-100">{formatLongDate(p.updated)}</p>
                    <a className={meta} href="/">
                      {p.kind}
                    </a>
                    <span className={meta}>{p.status}</span>
                  </div>
                  <div className="">
                    <h1 data-article-hero-copy-region="headline" className={`text-h1 toc-collision-target max-w-250 text-primary-100 text-balance ${scrollMt}`}>
                      <span className="ZKn7Gq_plainTitle">{p.name}</span>
                      <span aria-hidden="true" className="ZKn7Gq_title">
                        {words.map((w, wi) => (
                          <span key={wi}>
                            {wi > 0 && <span data-flare-space="true"> </span>}
                            <span className="ZKn7Gq_word">
                              {[...w].map((ch) => (
                                <span key={letter} data-flare-letter={letter++}>
                                  {ch}
                                </span>
                              ))}
                            </span>
                          </span>
                        ))}
                      </span>
                    </h1>
                  </div>
                  <div className={`${grid} mt-6 w-full`}>
                    <p
                      data-article-hero-copy-region="subhead"
                      className="col-span-full toc-collision-target text-primary-100 col-span-full toc-visible:@md:col-start-1 @md:col-span-8 @md:col-start-3 justify-self-center text-balance"
                    >
                      {p.lede}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="@container w-full max-w-container @md:shaded-container:px-0!">
          <div className={`max-w-container @container w-full ${grid}`}>
            <div data-show-toc="true" className="@container col-span-full w-full min-w-0 md:col-span-10 md:col-start-3">
              <div className={`${grid} @md:w-full article-actions-spacing pt-20 w-full`}>
                <div
                  data-article-hero-actions="true"
                  data-article-hero-copy-region="support"
                  className={`${prose} flex w-full flex-wrap items-start justify-between gap-x-6 gap-y-3 border-t border-t-primary-4 pt-3`}
                >
                  <div className="w-fit max-w-full min-w-0 flex-col">
                    <div className="grid min-h-10 items-center">
                      <div className="relative flex">
                        <div className="flex items-center">
                          {p.action ? (
                            <a
                              href={p.action.href}
                              className="ease-curve-a disabled:text-gray-40 items-center justify-center outline-offset-2 duration-200 focus-visible:outline focus-visible:outline-offset-0 flex rounded-full transition size-8 bg-primary-4 focus:outline-primary-12 text-primary-100 hover:bg-primary-12 backdrop-blur-[4.375rem] p-6xs relative shrink-0 grow-0"
                              aria-label={p.action.label}
                            >
                              {external ? <ArrowOut /> : <Chevron />}
                            </a>
                          ) : null}
                          <span className={`shrink grow text-cta${p.action ? " ps-3" : ""}`}>
                            <span className="flex items-center gap-3">
                              <span>{p.action?.label ?? p.status}</span>
                              <span className="border-s border-s-primary-4 py-1 ps-3 tabular-nums">{p.stat}</span>
                            </span>
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-4 ms-auto">
                    <div className="relative">
                      <div className="flex items-center gap-1">
                        <span className="text-cta">
                          <Share />
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className={`max-w-container @container w-full ${grid}`}>
        <ArticleToc items={toc} />
        <div className={`max-w-container @container w-full ${grid} multi-columns:flex multi-columns:px-0 in-data-article-contained:flex in-data-article-contained:flex-col col-span-full min-w-0 md:row-start-1`}>
          {intro.body.map((t, i) => (
            <Para key={i} text={t} first={i === 0} />
          ))}
          <FigureBlock items={[p.cover]} />
          {intro.figure && <FigureBlock items={intro.figure.items} />}
          {rest.map((s) => (
            <SectionBlock key={s.id} s={s} />
          ))}
        </div>
      </div>

      <section id="citations" className="max-w-container @container w-full scroll-mt-anchor-offset">
        <div className={`rounded-md bg-primary-4 py-8 md:py-16 ${grid}`}>
          <div className={`flex flex-col gap-8 px-5 @md:px-0 ${prose}`}>
            <section className="w-full">
              <ul className="flex flex-wrap gap-3">
                {p.tags.map((t) => (
                  <li key={t}>
                    <span className="transition ease-curve-a duration-250 block rounded-xl bg-primary-4 px-3 py-2! text-nav hover:bg-primary-12">{t}</span>
                  </li>
                ))}
              </ul>
            </section>
            {p.facts.map((f) => (
              <div key={f.label}>
                <h2 className="mb-3 text-p2 text-primary-60">{f.label}</h2>
                <div className="text-p2">
                  {f.href ? (
                    <a className="transition ease-curve-a duration-250 text-primary-100 hover:text-primary-60 underline-offset-[0.25rem] decoration-1 underline relative" href={f.href}>
                      {f.value}
                    </a>
                  ) : (
                    f.value
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <Rail title="Keep reading" href="/" link="View all" items={others} />
    </article>
  );
}

function SectionBlock({ s }: { s: { id: string; heading: string; body: string[]; figure?: { items: Media[] } } }) {
  return (
    <>
      <Heading id={s.id} text={s.heading} />
      {s.body.map((t, i) => (
        <Para key={i} text={t} />
      ))}
      {s.figure && <FigureBlock items={s.figure.items} />}
    </>
  );
}
