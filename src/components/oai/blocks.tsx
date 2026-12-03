import type { Media } from "@/lib/work";
import { formatDate } from "@/lib/work";
import { Frame } from "@/components/oai/frame";
import { Chevron } from "@/components/oai/icons";
import { Plot } from "@/components/plot/plot";
import type { FigId } from "@/components/plot/registry";

// openai.com homepage blocks, rebuilt from their markup with Athion content.

export type Card = {
  href: string;
  title: string;
  tag?: string;
  date?: string; // ISO day
  extra?: string; // e.g. "22 min read"
  more?: string; // "Watch the recording" style link line
  media?: Media;
  mobileMedia?: Media; // 4:5 crop for the featured tile on phones
  fig?: { ids: FigId[]; loop?: boolean; bare?: boolean }; // a drawing in place of the picture
};

// A tile holding a patent drawing instead of a picture: the same rounded frame and
// hover zoom as openai.com's image tiles, with the pen drawing it when it comes into view.
function Tile({ c, ratio, scale, sizes, priority, mobile }: { c: Card; ratio: string; scale: "101.25" | "102.5" | "104"; sizes: string; priority?: boolean; mobile?: boolean }) {
  if (c.fig)
    return (
      <div className="plot-tile relative w-full overflow-hidden rounded-md" style={{ aspectRatio: ratio, ["--tile-scale" as string]: Number(scale) / 100 }}>
        <Plot ids={c.fig.ids} loop={c.fig.loop} bare={c.fig.bare} label={!c.fig.bare && !c.fig.loop ? false : undefined} pad={c.fig.bare ? 14 : 28} seconds={c.fig.bare ? 2.5 : 4.5} fill />
      </div>
    );
  const m = (mobile ? c.mobileMedia : undefined) ?? c.media!;
  return <Frame m={m} ratio={ratio} scale={scale} sizes={sizes} priority={priority} loadingSurface={mobile} />;
}

const cardLink =
  "transition ease-curve-a duration-250 block w-full pt-4 transition-[opacity,background] duration-medium ease-curve-d after:absolute after:inset-0 after:content-['']";

function label(c: Card) {
  return [c.title, c.tag, c.date ? formatDate(c.date) : undefined].filter(Boolean).join(" - ");
}

function Meta({ c, pe }: { c: Card; pe?: string }) {
  return (
    <p className={`flex flex-wrap gap-x-3 gap-y-2 text-meta${pe ? ` ${pe}` : ""}`}>
      {c.tag && <span>{c.tag}</span>}
      <span className="flex flex-wrap gap-x-3 gap-y-2">
        {c.date && (
          <time className="text-nowrap text-primary-60" dateTime={c.date}>
            {formatDate(c.date)}
          </time>
        )}
        {c.extra && <span className="text-nowrap text-primary-60">{c.extra}</span>}
      </span>
    </p>
  );
}

function BigText({ c }: { c: Card }) {
  return (
    <a aria-label={label(c)} className={cardLink} href={c.href}>
      <div className="relative w-full text-primary-100">
        <div className="mb-4 text-h2 @md:pe-20">{c.title}</div>
        <Meta c={c} pe="@md:pe-8" />
      </div>
    </a>
  );
}

function SmallText({ c }: { c: Card }) {
  return (
    <a aria-label={label(c)} className={cardLink} href={c.href}>
      <div className="relative w-full text-primary-100">
        <div className="mb-4 text-h5 @md:pe-8">{c.title}</div>
        <Meta c={c} pe="@md:pe-3" />
        {c.more && (
          <span className="mt-4 inline-flex w-fit items-center gap-[0.3em] text-cta text-primary-100 transition-colors duration-short ease-curve-a group-hover:text-primary-60">
            {c.more}
            <Chevron />
          </span>
        )}
      </div>
    </a>
  );
}

export function SectionHeader({ title, href, link }: { title: string; href?: string; link?: string }) {
  return (
    <div className="max-w-container mb-8 flex items-baseline justify-between">
      <div>
        <h2 className="text-h4 text-primary-100">{title}</h2>
      </div>
      {href && link && (
        <a
          className="transition duration-short ease-curve-a rounded-[2.5rem] text-nowrap min-h-8 flex items-center justify-center gap-[0.3em] text-cta focus:outline outline-offset-2 h-[2.5rem] min-h-0 text-primary-100 hover:text-primary-60 disabled:text-primary-44 focus:outline-none focus-visible:outline-primary-44 px-0 !rounded"
          href={href}
        >
          {link}
        </a>
      )}
    </div>
  );
}

// The big pinned tile (3 of 4 columns) with the stacked side cards.
export function Featured({ main, side }: { main: Card; side: Card[] }) {
  return (
    <div className="@container w-full">
      <div className="grid w-full grid-cols-1 gap-6 @lg:max-w-container @lg:grid-cols-4">
        <div className="mb-6 grid-cols-1 self-start @lg:sticky @lg:top-header-h @lg:col-span-3 @lg:mb-0">
          <div className="block px-6 md:hidden">
            <div className="group relative">
              <Tile c={main} ratio="4/5" scale="101.25" sizes="100vw" mobile />
              <BigText c={main} />
            </div>
          </div>
          <div className="relative hidden px-6 md:block @md:px-8 @lg:px-0 @lg:pb-(--pb)">
            <div className="group relative">
              <Tile c={main} ratio="16/9" scale="101.25" sizes="(min-width: 1728px) 1296px, (min-width: 1024px) 75vw, 100vw" priority />
              <BigText c={main} />
            </div>
          </div>
        </div>
        <div className="col-span-1 grid-cols-1 gap-x-4 gap-y-16 px-6 @md:px-8 @lg:grid-cols-1 @lg:px-0 grid @md:grid-cols-3">
          {side.map((c) => (
            <div key={c.href} className="relative @lg:pb-(--pb)">
              <div className="group relative">
                <Tile c={c} ratio="1/1" scale="102.5" sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 100vw" />
                <SmallText c={c} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// "Recent news": two columns of square thumbnails with the headline beside.
export function NewsGrid({ title, href, link, items }: { title: string; href?: string; link?: string; items: Card[] }) {
  return (
    <div className="@container w-full">
      <SectionHeader title={title} href={href} link={link} />
      <div className="max-w-container @container w-full grid grid-cols-1 gap-6 @lg:grid-cols-2">
        {items.map((c) => (
          <div key={c.href + c.title} className="group relative">
            <div className="group flex w-full items-center overflow-hidden">
              <div className="relative aspect-square flex-[0_0_7.5rem] md:flex-[0_0_11.563rem]">
                <Tile c={c} ratio="1/1" scale="104" sizes="(min-width: 768px) 185px, 120px" />
              </div>
              <a
                aria-label={label(c)}
                className="transition ease-curve-a duration-250 flex-auto ps-5 text-primary-100 @lg:ps-8 @xl:pe-16 after:absolute after:inset-0 after:content-['']"
                href={c.href}
              >
                <div>
                  <div className="mb-4 text-h5">{c.title}</div>
                  <Meta c={c} />
                </div>
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// "Stories" / "Latest research": a three-up rail that scrolls sideways on phones.
export function Rail({ title, href, link, items }: { title: string; href?: string; link?: string; items: Card[] }) {
  return (
    <div className="@container w-full">
      <SectionHeader title={title} href={href} link={link} />
      <div className="@lg:max-w-container flex w-auto">
        <div className="w-full toc-collision-target no-scrollbar snap-x snap-mandatory overflow-x-auto overflow-y-hidden">
          <div className="@md:gap-6 flex min-w-4xl px-6 pe-6 @md:min-w-[unset] @md:px-8 @lg:px-0 grid flex-none grid-cols-3">
            {items.map((c) => (
              <div key={c.href + c.title} className="relative mb-8 @md:mb-0 snap-start ps-6 @md:ps-0 min-w-[calc(100%/3)] ps-0 last:me-0">
                <div className="group relative">
                  <Tile c={c} ratio="1/1" scale="102.5" sizes="(min-width: 1728px) 576px, 33vw" />
                  <SmallText c={c} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function Cta({ title, action, href }: { title: string; action: string; href: string }) {
  return (
    <div className="@container w-full multi-columns:px-0 max-w-container">
      <div className="toc-visible:md:grid-cols-10 grid grid-cols-12 gap-x-(--grid-gap) [--grid-gap:8px] md:[--grid-gap:16px] lg:[--grid-gap:24px] relative isolate overflow-hidden rounded-md bg-primary-4">
        <div className="col-span-full toc-visible:@md:col-start-1 @md:col-span-8 @md:col-start-3 relative flex flex-col px-4 py-30 @md:px-0">
          <h2 className="text-center text-h2">
            <span className="">{title}</span>
          </h2>
          <div className="flex flex-col items-center justify-center">
            <div className="flex flex-row flex-wrap items-center justify-center gap-5 pt-8">
              <a
                className="transition duration-short ease-curve-a rounded-[2.5rem] text-nowrap min-h-8 flex items-center justify-center gap-[0.3em] text-cta focus:outline outline-offset-2 h-[2.5rem] bg-primary-4 text-primary-100 px-5 hover:bg-primary-12 disabled:bg-primary-4 disabled:text-primary-60 focus:bg-primary-12 focus:outline-primary-12"
                href={href}
              >
                {action}
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
