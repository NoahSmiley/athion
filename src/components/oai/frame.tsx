import type { Media } from "@/lib/work";

// openai.com's image frame, verbatim: a placeholder plate, then the rounded
// clipping wrapper whose image scales up when the card is hovered.
const wrap = (scale: string) =>
  `rounded-md [&_img]:translate-0 [&_video]:translate-0 [&_img]:scale-100 [&_img]:transition-transform [&_img]:duration-300 [&_video]:transition-transform [&_video]:duration-200 **:data-media-overlay-text:scale-100 **:data-media-overlay-text:transition-transform **:data-media-overlay-text:duration-300 group-hover:[&_img]:scale-${scale} group-hover:[&_video]:scale-${scale} group-hover:**:data-media-overlay-text:scale-${scale} w-full mx-auto transition-opacity duration-medium ease-curve-c max-w-container-desktop relative min-h-0 overflow-hidden`;

export function OImg({ m, sizes, priority }: { m: Media; sizes: string; priority?: boolean }) {
  const small = Math.min(800, m.w);
  const srcSet = small === m.w ? undefined : `${m.src}-800.webp ${small}w, ${m.src}.webp ${m.w}w`;
  return (
    <img
      alt={m.alt}
      data-nosnippet="true"
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      data-nimg="fill"
      className="object-cover object-center"
      style={{ position: "absolute", height: "100%", width: "100%", left: "0", top: "0", right: "0", bottom: "0", color: "transparent", objectPosition: m.pos }}
      sizes={sizes}
      srcSet={srcSet}
      src={`${m.src}.webp`}
    />
  );
}

export function Frame({
  m,
  ratio,
  scale,
  sizes,
  priority,
  loadingSurface,
}: {
  m: Media;
  ratio: string; // "16/9", "1/1", "4/5"
  scale: "101.25" | "102.5" | "104";
  sizes: string;
  priority?: boolean;
  loadingSurface?: boolean;
}) {
  return (
    <>
      <div className="absolute inset-s-0 top-0 w-full rounded-md bg-primary-12" style={{ aspectRatio: ratio }} />
      <div className={wrap(scale)}>
        <div className="relative min-h-0 w-full" style={{ aspectRatio: ratio }}>
          <div className="size-full">
            <div
              className={
                loadingSurface
                  ? "group relative overflow-hidden rounded-none image-aspect-center aspect-(--image-aspect-ratio) max-h-full max-w-full bg-surface-loading"
                  : "group relative overflow-hidden rounded-none image-aspect-center aspect-(--image-aspect-ratio) max-h-full max-w-full bg-transparent transition-[background] duration-medium ease-curve-d"
              }
              style={{ "--image-aspect-ratio": ratio } as React.CSSProperties}
            >
              <OImg m={m} sizes={sizes} priority={priority} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
