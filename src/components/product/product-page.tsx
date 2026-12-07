import { OImg } from "@/components/oai/frame";
import { ArrowOut } from "@/components/oai/icons";
import { Field, Plot } from "@/components/plot/plot";
import type { Action, ProductPage, ScreenCard } from "@/lib/pages";
import { arrange, type Platform, type Shown } from "@/lib/platform";
import { formatDate, type Project, type Update } from "@/lib/work";

// openai.com/codex, block for block, with Athion's drawings where Codex has its
// flower video and product composites: hero over a moving line field with the
// product's figure, alternating feature rows each with its own figure, the product
// on real screens, recent changes, the details, and a closing band. Every
// drawing on a page is its own; none is borrowed from another page.

const grid = "@container w-full toc-visible:md:grid-cols-10 grid grid-cols-12 gap-x-(--grid-gap) [--grid-gap:8px] md:[--grid-gap:16px] lg:[--grid-gap:24px]";
const introCol = "col-span-full toc-visible:@md:col-span-8 toc-visible:@md:col-start-1 @md:col-span-10 @md:col-start-2 @lg:col-span-8 @lg:col-start-3";
const btn = "transition duration-short ease-curve-a rounded-[2.5rem] text-nowrap min-h-8 flex items-center justify-center gap-[0.3em] text-cta focus:outline outline-offset-2 h-[2.5rem]";
const primary = `${btn} bg-primary-100 text-secondary-100 px-5 hover:bg-primary-80 disabled:bg-primary-4 disabled:text-primary-60 focus:bg-primary-80 focus:outline-primary-12`;
const secondary = `${btn} bg-primary-4 text-primary-100 px-5 hover:bg-primary-12 disabled:bg-primary-4 disabled:text-primary-60 focus:bg-primary-12 focus:outline-primary-12`;
// The other platform's download beside the visitor's own: grey and underlined, like the Details links.
const quiet = `${btn} text-primary-60 px-3 underline decoration-1 underline-offset-[0.25rem] hover:text-primary-100 focus:outline-primary-12`;
const looks = { primary, secondary, quiet };
const screens = { touch: " touch-only", "no-touch": " no-touch" }; // globals.css

function Button({ a, kind, full, on }: { a: Action; kind: Shown["look"]; full?: boolean; on?: Shown["on"] }) {
  return (
    <a className={`${looks[kind]}${full ? " w-full" : ""}${on ? screens[on] : ""}`} href={a.href} {...(a.external ? { target: "_blank", rel: "noreferrer" } : {})}>
      {a.label}
      {a.external && (
        <>
          <ArrowOut />
          <span className="sr-only">(opens in a new window)</span>
        </>
      )}
    </a>
  );
}

// One region of a screenshot at about its real size, bleeding off the card.
function Cropped({ c }: { c: ScreenCard }) {
  const m = c.media!, k = c.crop!, w = m.w * k.scale, h = m.h * k.scale, [ax, ay] = k.at ?? [0.5, 0.5];
  if (k.panel) {
    // Only one part of the screen, floating on the card like a menu.
    const [x0, y0, x1, y1] = k.panel, pw = (x1 - x0) * w, ph = (y1 - y0) * h;
    return (
      <div className="product-panel" style={{ width: pw, height: ph, left: k.bleed ? `${ax * 100}%` : `calc(${ax * 100}% - ${pw / 2}px)`, top: `calc(${ay * 100}% - ${ph / 2}px)`, borderRadius: k.round ?? 12 }}>
        <img src={`${m.src}.webp`} alt={m.alt} loading="lazy" decoding="async" style={{ width: w, height: h, left: -x0 * w, top: -y0 * h }} />
      </div>
    );
  }
  return (
    <img
      src={`${m.src}.webp`}
      alt={m.alt}
      loading="lazy"
      decoding="async"
      className="product-crop"
      style={{ width: w, height: h, left: `calc(${ax * 100}% - ${k.focus[0] * w}px)`, top: `calc(${ay * 100}% - ${k.focus[1] * h}px)`, borderRadius: k.round ?? 10 }}
    />
  );
}

// Downloads come arranged for the visitor's platform (lib/platform.ts).
function Buttons({ actions, platform, className = "" }: { actions: Action[]; platform: Platform | null; className?: string }) {
  return (
    <div className={`flex flex-row flex-wrap items-center justify-center gap-2 ${className}`}>
      {arrange(actions, platform).map((s) => (
        <Button key={`${s.a.href} ${s.look}`} a={s.a} kind={s.look} on={s.on} />
      ))}
    </div>
  );
}

// The centred heading block every Codex section opens with.
function Intro({ h, sub, actions, platform = null, as = "h2" }: { h: string; sub?: string; actions?: Action[]; platform?: Platform | null; as?: "h1" | "h2" }) {
  const H = as;
  return (
    <div className={`${grid} multi-columns:px-0 max-w-container`}>
      <div className={introCol}>
        <div className="relative flex flex-col items-center text-center">
          <H className={`${as === "h1" ? "text-h1" : "text-h2"} max-w-250 text-primary-100 text-balance scroll-mt-anchor-offset`}>{h}</H>
          {sub && (
            <div className={`${grid} mt-6 w-full`}>
              <p className="col-span-full text-primary-100 @md:col-span-8 @md:col-start-3 justify-self-center text-balance">{sub}</p>
            </div>
          )}
          {actions && actions.length > 0 && <Buttons actions={actions} platform={platform} className="mt-8" />}
        </div>
      </div>
    </div>
  );
}

function Section({ children, id }: { children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="group/component-group @container scroll-mt-anchor-offset">
      <div className={grid}>
        <div className="col-span-full grid w-full grid-cols-1 items-stretch gap-12 @md:gap-16 *:first:-mb-7 @md:*:first:-mb-10">{children}</div>
      </div>
    </section>
  );
}

export function ProductPageView({ page, project, updates, platform }: { page: ProductPage; project: Project; updates: Update[]; platform: Platform | null }) {
  return (
    <div className="flex min-w-0 flex-col gap-20 @md:gap-30 mt-10">
      {/* Hero: the field sits behind the heading and fades into the page. */}
      <section className="relative">
        <Field kind={page.field} className="product-field" focus={[0.5, 0.36, 0.5]} />
        <div className="@container w-full max-w-container">
          <div className="relative w-full">
            <Intro as="h1" h={page.title} sub={page.sub} actions={page.actions} platform={platform} />
            <figure className={`${grid} max-w-container product-runs-figure`}>
              <figcaption className="col-span-full @md:col-span-6 @md:col-start-4 mb-6 text-center text-p1 text-pretty text-primary-60 @md:mb-8">{page.runsOn.caption}</figcaption>
              <div className="product-runs col-span-full flex flex-wrap items-center justify-center gap-y-4">
                {page.runsOn.names.map((n) => (
                  <span key={n} className="text-h4 text-primary-100">
                    {n}
                  </span>
                ))}
              </div>
            </figure>
            <div className="product-hero-fig mx-auto w-full">
              <Plot ids={[page.hero]} numbers={[1]} seconds={7.5} className="product-sheet" />
            </div>
          </div>
        </div>
      </section>

      {/* Feature rows: text bottom-aligned beside a two-thirds figure, sides alternating. */}
      <Section id="features">
        <Intro h={page.featuresTitle} />
        <div>
          {page.features.map((f, i) => (
            <div key={f.id} id={f.id} className={`max-w-container ${grid} not-last:mb-6 @lg:not-last:mb-16 scroll-mt-anchor-offset`}>
              <div className="col-span-full grid grid-cols-1 gap-6 @md:grid-cols-3 @md:items-stretch @md:gap-x-8">
                <div className={`order-1 @md:flex @md:flex-col @md:justify-end ${i % 2 ? "@md:order-2" : ""}`}>
                  <div className="prose max-w-none text-pretty">
                    <h3>{f.heading}</h3>
                    <p>{f.body}</p>
                  </div>
                </div>
                <div className={`order-2 @md:col-span-2 ${i % 2 ? "@md:order-1" : "@md:order-2"}`}>
                  <Plot ids={[f.fig]} numbers={[i + 2]} className="product-sheet product-feature-fig" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* The product on real screens, like Codex's "everywhere you code" cards. */}
      <Section>
        <Intro h={page.screens.title} sub={page.screens.sub} />
        <div className={`${grid} max-w-container`}>
          <div className={`col-span-full grid w-full grid-cols-1 items-stretch gap-5 @md:gap-6 @sm:grid-cols-2 ${page.screens.cards.length > 2 ? "@md:grid-cols-4" : ""} @md:gap-y-12`}>
            {page.screens.cards.map((c) => (
              <div key={c.title} className="group/cta-card flex flex-col gap-4 rounded-md bg-primary-4 p-2">
                <div className="product-shot relative w-full overflow-hidden rounded-sm" style={{ aspectRatio: page.screens.cards.length > 2 ? "1.225" : "16 / 9" }}>
                  {c.media && c.crop ? <Cropped c={c} /> : c.media ? <OImg m={c.media} sizes="(min-width: 768px) 33vw, 100vw" /> : c.fig ? <Plot ids={[c.fig]} bare pad={18} fill /> : null}
                </div>
                <div className="flex flex-1 flex-col justify-between gap-8 px-3 pb-3">
                  <h3 className="text-h4">{c.title}</h3>
                  {c.action && (
                    <div className="flex flex-wrap items-end gap-2">
                      <Button a={c.action} kind="primary" full />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </Section>

      {/* Recent changes, in the place of Codex's testimonials. */}
      {updates.length > 1 && (
        <Section>
          <Intro h="Recently" />
          <div className={`${grid} max-w-container`}>
            <div className="col-span-full grid gap-6 grid-cols-1 @md:grid-cols-12">
              {updates.map((u) => (
                <a key={u.href + u.title} href={u.href} className="flex flex-col justify-between gap-6 rounded-md bg-primary-4 p-8 @md:gap-8 @md:col-span-6 @lg:col-span-4 transition-colors duration-short hover:bg-primary-12">
                  <p className="text-h4 text-pretty">{u.title}</p>
                  <p className="text-caption text-primary-60">
                    <time dateTime={u.date}>{formatDate(u.date)}</time>
                  </p>
                </a>
              ))}
            </div>
          </div>
        </Section>
      )}

      {/* The details, as quiet rows. */}
      <Section>
        <Intro h="Details" />
        <div className={`${grid} max-w-container`}>
          <dl className="col-span-full grid grid-cols-1 gap-x-6 @md:grid-cols-2 @lg:col-span-10 @lg:col-start-2 @lg:grid-cols-3">
            {project.facts.map((f) => (
              <div key={f.label} className="border-t border-primary-12 py-5">
                <dt className="mb-2 text-p2 text-primary-60">{f.label}</dt>
                <dd className="text-p1">
                  {f.href ? (
                    <a className="underline decoration-1 underline-offset-[0.25rem] hover:text-primary-60" href={f.href}>
                      {f.value}
                    </a>
                  ) : (
                    f.value
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </Section>

      {/* Closing band: the field rises out of the black behind the last call. */}
      <div className="@container w-full multi-columns:px-0">
        <div className={`${grid} relative isolate`}>
          <Field kind={page.field} className="product-field-close" focus={[0.5, 0.6, 0.55]} />
          <div className="col-span-full @md:col-span-8 @md:col-start-3 relative flex flex-col px-4 py-30 @md:px-0 md:py-50">
            <h2 className="text-center text-h2">{page.close.title}</h2>
            <div className="pt-3 text-center text-balance text-primary-60">{page.close.sub}</div>
            <Buttons actions={page.close.actions} platform={platform} className="pt-8" />
          </div>
        </div>
      </div>
    </div>
  );
}
