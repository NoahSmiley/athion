import type { Media as MediaT } from "@/lib/work";

type Props = {
  media: MediaT;
  sizes: string;
  priority?: boolean;
  className?: string;
};

function sources(media: MediaT) {
  const small = Math.min(800, media.w);
  const large = media.w;
  const src = `${media.src}.webp`;
  const srcSet = small === large ? undefined : `${media.src}-800.webp ${small}w, ${src} ${large}w`;
  return { src, srcSet };
}

// Fills its parent, which sets the aspect ratio. Screenshots that would crop
// badly (phones, tablets, icons) sit on a blurred copy of themselves, the way
// openai.com sets product shots on colour fields.
export function Media({ media, sizes, priority, className }: Props) {
  const { src, srcSet } = sources(media);
  const fit = media.fit ?? "cover";
  const loading = priority ? "eager" : "lazy";
  const fetchPriority = priority ? "high" : undefined;

  if (fit === "cover") {
    return (
      <div className={`media media-cover ${className ?? ""}`}>
        <img
          src={src}
          srcSet={srcSet}
          sizes={sizes}
          alt={media.alt}
          loading={loading}
          fetchPriority={fetchPriority}
          decoding="async"
          style={media.pos ? { objectPosition: media.pos } : undefined}
        />
      </div>
    );
  }

  // Screen corner radius in container units: phones, tablets, then landscape screens.
  const tall = media.h / media.w;
  const radius = fit === "device" ? (tall > 1.8 ? "5.2cqh" : tall > 1 ? "1.6cqh" : "0.9cqw") : undefined;

  return (
    <div className={`media media-${fit} ${className ?? ""}`} style={radius ? ({ "--r": radius } as React.CSSProperties) : undefined}>
      <img className="media-field" src={`${media.src}-800.webp`} alt="" aria-hidden loading={loading} decoding="async" />
      <img
        className="media-subject"
        src={src}
        srcSet={srcSet}
        sizes={sizes}
        alt={media.alt}
        loading={loading}
        fetchPriority={fetchPriority}
        decoding="async"
      />
    </div>
  );
}
