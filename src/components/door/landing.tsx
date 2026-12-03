import { Door, type DoorMode } from "@/components/door/door";
import { Orbit } from "@/components/door/orbit";

// What a visitor who isn't signed in sees: one quiet screen. The name, one
// line, and a discreet way in. Nothing is explained or sold; the restraint is
// the message. /login and /signup render the same screen in another mode.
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
        <Orbit />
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
