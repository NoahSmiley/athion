import { Door, type DoorMode } from "@/components/door/door";
import { Orbit } from "@/components/door/orbit";
import { Knock } from "@/components/door/knock";
import { art } from "@/lib/art";

// What a visitor who isn't signed in sees. Athion presents itself as a small
// software house: the work, a few principles, and one quiet line about access.
// No counts, no prices, no sign-up button; the only ways in are an invitation
// or an account.
export function Landing({
  mode = "code",
  code,
  redirect,
  reset,
  full = true,
}: {
  mode?: DoorMode;
  code?: string;
  redirect?: string | null;
  reset?: boolean;
  full?: boolean; // false on /login and /signup: the door alone
}) {
  const work = [
    { name: "Volumes", line: "Music, audiobooks and books in one quiet app, with your place kept on every device.", where: "iPhone, iPad, Mac and Windows", media: art.inside[0] },
    { name: "Prime", line: "Films and series, in their original quality, on Apple TV.", where: "Apple TV and the web", media: art.cards.prime },
    { name: "Flux", line: "Voice rooms and conversation, without the noise.", where: "Mac, Windows and iPhone", media: art.cards.flux },
  ];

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

      <section className={full ? "door-hero" : "door-hero door-hero-alone"}>
        <Orbit />
        <div className="door-hero-fade" aria-hidden="true" />
        <div className="door-hero-inner">
          <Door mode={mode} code={code} redirect={redirect ?? null} reset={reset} open={!full} />
        </div>
      </section>

      {full && (
        <>
          <section className="door-section">
            <div className="door-wrap">
              <p className="door-label">The work</p>
              <div className="door-rooms">
                {work.map((w) => (
                  <figure key={w.name} className="door-room">
                    <span className="door-room-media">
                      <img src={`${w.media.src}-800.webp`} srcSet={`${w.media.src}-800.webp 800w, ${w.media.src}.webp 1600w`} sizes="(min-width: 900px) 33vw, 100vw" alt={w.media.alt} loading="lazy" />
                    </span>
                    <figcaption>
                      <span className="door-room-name">{w.name}</span>
                      <span className="door-room-line">{w.line}</span>
                      <span className="door-room-stat">{w.where}</span>
                    </figcaption>
                  </figure>
                ))}
              </div>
            </div>
          </section>

          <section className="door-section">
            <div className="door-wrap">
              <p className="door-label">Principles</p>
              <div className="door-rules">
                <div>
                  <h3>Yours alone</h3>
                  <p>What you play, read and watch belongs to you. Nothing one person does is ever shown to another.</p>
                </div>
                <div>
                  <h3>Owned, not rented</h3>
                  <p>Every Athion service runs on our own hardware, in one rack, with no cloud in between.</p>
                </div>
                <div>
                  <h3>Nothing to sell you</h3>
                  <p>No ads, no tracking, no third-party analytics. You are not the product.</p>
                </div>
              </div>
            </div>
          </section>

          <section className="door-section door-last">
            <div className="door-wrap door-again">
              <p className="door-close">Athion is available by invitation.</p>
              <Knock className="door-quiet">
                I have an invitation
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                  <path fill="currentColor" d="M6.9 2.15a.6.6 0 0 1 .85 0l3.4 3.43a.6.6 0 0 1 0 .84l-3.4 3.43a.6.6 0 1 1-.85-.84L9.27 6.6H1.4a.6.6 0 0 1 0-1.2h7.87L6.9 2.99a.6.6 0 0 1 0-.84Z" />
                </svg>
              </Knock>
            </div>
          </section>
        </>
      )}

      <footer className="door-foot">
        <span>© 2026 Athion</span>
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
        <a href="https://status.athion.me">Status</a>
      </footer>
    </div>
  );
}
