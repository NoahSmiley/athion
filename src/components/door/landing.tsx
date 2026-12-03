import { Door, type DoorMode } from "@/components/door/door";
import { Orbit } from "@/components/door/orbit";
import { Knock } from "@/components/door/knock";
import { getLibraryCounts, getMemberCount, spell } from "@/lib/door";
import { art } from "@/lib/art";

const n = (v: number) => v.toLocaleString("en-US");

function ago(ms: number): string {
  const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} minute${m === 1 ? "" : "s"} ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} hour${h === 1 ? "" : "s"} ago`;
  return new Date(ms).toLocaleDateString("en-US", { month: "long", day: "numeric" });
}

// What a visitor who isn't a member sees: the door over the living key art,
// and below it what the members have, which they can look at and not open.
export async function Landing({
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
  const [lib, members] = await Promise.all([getLibraryCounts(), getMemberCount()]);

  const rooms = [
    {
      name: "Volumes",
      line: "Music, audiobooks and books in one app, with your place kept on every device.",
      stat: `${n(lib.tracks)} tracks in lossless · ${n(lib.audiobooks)} audiobooks · ${n(lib.radioNights)} nights of radio`,
      media: art.inside[0],
    },
    {
      name: "Prime",
      line: "Films and series from the library on Apple TV and the web.",
      stat: `${n(lib.films)} films · ${n(lib.series)} series · ${n(lib.episodes)} episodes`,
      media: art.cards.prime,
    },
    {
      name: "Flux",
      line: "Group chat with voice rooms, screen sharing and music you listen to together.",
      stat: "Mac, Windows and iPhone",
      media: art.cards.flux,
    },
    {
      name: "The homelab",
      line: "The rack in the house that runs every bit of it. Nothing is rented from a cloud.",
      stat: "42U · Proxmox · UniFi",
      media: art.cards.homelab,
    },
  ];

  const figures = [
    { v: n(lib.tracks), l: "tracks, lossless" },
    { v: n(lib.albums), l: "albums" },
    { v: n(lib.films), l: "films" },
    { v: n(lib.episodes), l: "episodes of television" },
    { v: n(lib.audiobookHours), l: "hours of audiobooks" },
    { v: n(lib.radioNights), l: "nights of late-night radio" },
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
          <Door mode={mode} code={code} redirect={redirect ?? null} members={members ? spell(members) : null} reset={reset} />
        </div>
        {full && (
          <a className="door-scroll" href="#inside" aria-label="What members have">
            <span />
          </a>
        )}
      </section>

      {full && (
        <>
          <section id="inside" className="door-section">
            <div className="door-wrap">
              <h2 className="door-h2">What members have</h2>
              <div className="door-rooms">
                {rooms.map((r) => (
                  <Knock key={r.name} name={r.name} className="door-room">
                    <span className="door-room-media">
                      <img src={`${r.media.src}-800.webp`} srcSet={`${r.media.src}-800.webp 800w, ${r.media.src}.webp 1600w`} sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw" alt={r.media.alt} loading="lazy" />
                      <span className="door-lock">
                        <svg width="10" height="12" viewBox="0 0 10 12" aria-hidden="true">
                          <path fill="currentColor" d="M5 0a3.5 3.5 0 0 1 3.5 3.5V5h.25c.69 0 1.25.56 1.25 1.25v4.5c0 .69-.56 1.25-1.25 1.25h-7.5C.56 12 0 11.44 0 10.75v-4.5C0 5.56.56 5 1.25 5h.25V3.5A3.5 3.5 0 0 1 5 0Zm0 1.25A2.25 2.25 0 0 0 2.75 3.5V5h4.5V3.5A2.25 2.25 0 0 0 5 1.25Z" />
                        </svg>
                        Members
                      </span>
                    </span>
                    <span className="door-room-name">{r.name}</span>
                    <span className="door-room-line">{r.line}</span>
                    <span className="door-room-stat">{r.stat}</span>
                  </Knock>
                ))}
              </div>
            </div>
          </section>

          <section className="door-section">
            <div className="door-wrap">
              <h2 className="door-h2">In the library tonight</h2>
              <dl className="door-figures">
                {figures.map((f) => (
                  <div key={f.l}>
                    <dt>{f.l}</dt>
                    <dd>{f.v}</dd>
                  </div>
                ))}
              </dl>
              <p className="door-counted">{lib.live ? `Counted from the library ${ago(lib.countedAt)}.` : "Counted from the library this week."}</p>
            </div>
          </section>

          <section className="door-section">
            <div className="door-wrap">
              <h2 className="door-h2">How membership works</h2>
              <div className="door-rules">
                <div>
                  <h3>Invitations are issued by hand</h3>
                  <p>One at a time, to people the founder knows. Each code works once and expires after fourteen days. There is no waitlist and no sign-up form.</p>
                </div>
                <div>
                  <h3>Your account is yours</h3>
                  <p>History, progress and recommendations belong to the person who made them. Nothing one member does shows up for another.</p>
                </div>
                <div>
                  <h3>It runs on its own rack</h3>
                  <p>The library, the apps and this page are served from one rack in the founder&apos;s house. No ads, no tracking, no cloud in between.</p>
                </div>
              </div>
            </div>
          </section>

          <section className="door-section door-last">
            <div className="door-wrap door-again">
              <h2 className="door-h2">Have an invitation?</h2>
              <Knock name="" className="door-primary door-again-btn">
                Enter your code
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
