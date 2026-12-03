import { Door, type DoorMode } from "@/components/door/door";

// What a visitor who isn't signed in sees: one quiet screen. A photograph of the
// machines Athion runs on, the name, one line, and a discreet way in. Nothing is
// explained or sold; the restraint is the message. /login and /signup render
// the same screen in another mode.
// The hardware, lit like a product photograph (rendered by scripts/art/studio).
// Phones get a portrait frame whose upper part is dark for the text.
function Frame() {
  return (
    <picture className="door-frame">
      <source media="(max-aspect-ratio: 3/4)" srcSet="/door/rail-tall-860.webp 860w, /door/rail-tall-1290.webp 1290w" sizes="100vw" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/door/rail-1600.webp" srcSet="/door/rail-1600.webp 1600w, /door/rail-2880.webp 2880w" sizes="100vw" alt="" fetchPriority="high" />
    </picture>
  );
}

export function Landing({
  mode = "code",
  code,
  redirect,
  reset,
  open = false,
}: {
  mode?: DoorMode;
  code?: string;
  redirect?: string | null;
  reset?: boolean;
  open?: boolean; // show the code field straight away (on /signup)
}) {
  return (
    <div className="door">
      <header className="door-bar">
        <a href="/" className="athion-wordmark door-mark" aria-label="Athion">
          Athion
        </a>
        {mode !== "signin" && (
          <a href="/login" className="door-bar-link">
            Sign in
          </a>
        )}
      </header>

      <section className="door-hero">
        <Frame />
        <div className="door-hero-inner">
          <Door mode={mode} code={code} redirect={redirect ?? null} reset={reset} open={open || !!code} />
        </div>
      </section>

      <footer className="door-foot">
        <span>© 2026 Athion</span>
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
      </footer>
    </div>
  );
}
