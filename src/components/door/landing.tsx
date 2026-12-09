import { AthionMark } from "@/components/brand/mark";
import { Door, type DoorMode } from "@/components/door/door";
import { Drawing } from "@/components/door/drawing";
import { CspGuard } from "@/components/password/csp-guard";

// What a visitor who isn't signed in sees: one quiet screen. Drawings of the
// things Athion makes and the rack it runs on, plotted by a pen; one line, kept broad
// so it outlives any one project (the figures show the specifics, and the mark in the
// corner is the name); and a discreet way in. Nothing is explained or sold; the
// restraint is the message. /login and /signup render the same screen in another mode.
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
        <a href="/" className="door-mark" aria-label="Athion">
          <AthionMark className="athion-mark" />
        </a>
        {mode !== "signin" && (
          <a href="/login" className="door-bar-link">
            Sign in
          </a>
        )}
      </header>

      <section className="door-hero">
        <CspGuard />
        <Drawing />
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
