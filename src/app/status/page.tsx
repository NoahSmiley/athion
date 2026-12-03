import type { Metadata } from "next";
import { AthionMark } from "@/components/brand/mark";
import { getAllStatuses } from "@/lib/infra/status";
import { LiveRefresh } from "./live-refresh";
import { StatusFigure } from "./status-figure";

export const metadata: Metadata = {
  title: "Status",
  description: "Whether Athion's public services are answering, checked live.",
  themeColor: "#000000",
};

export const dynamic = "force-dynamic";
export const revalidate = 0;

// In the order they are drawn in the figure; their reference numerals follow it.
const SERVICES = [
  { key: "athionWeb", name: "athion.me", glyph: "web" },
  { key: "prime", name: "Prime", glyph: "tv" },
  { key: "minecraft", name: "Minecraft", glyph: "block" },
] as const;

const list = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

// status.athion.me: the same quiet black page as the landing. One line says how
// things are, the figure shows the rack wired to each service, and the rows give
// each one's state against the figure's numerals.
export default async function StatusPage() {
  const statuses = await getAllStatuses();
  const rows = SERVICES.map((s, i) => ({ ...s, n: 10 + i * 2, status: statuses[s.key] }));
  const down = rows.filter((r) => !r.status.online).map((r) => r.name);
  const head = down.length === 0 ? "Everything is running." : down.length === rows.length ? "Nothing is answering." : "Something is down.";
  const sub = down.length === 0 ? `${list(rows.map((r) => r.name))} are answering.` : `${list(down)} ${down.length === 1 ? "isn't" : "aren't"} answering right now.`;

  return (
    <div className="st">
      <LiveRefresh intervalSeconds={30} />
      <header className="st-bar">
        <a href="https://athion.me" className="st-mark" aria-label="Athion">
          <AthionMark className="athion-mark" />
        </a>
        <span className="st-live">Checked every 30 seconds</span>
      </header>

      <main className="st-main">
        <div className="st-copy">
          <h1 className="st-line">
            <span>{head}</span> {sub}
          </h1>
          <ul className="st-rows">
            {rows.map((r) => (
              <li key={r.key} className="st-row">
                <span className="st-n">{r.n}</span>
                <span className="st-name">
                  {r.name}
                  {r.status.players != null && r.status.maxPlayers != null && (
                    <span className="st-dim"> {r.status.players} of {r.status.maxPlayers} playing</span>
                  )}
                </span>
                <span className={r.status.online ? "st-state" : "st-state st-state-down"}>
                  {r.status.online ? "Running" : "Down"}
                  {r.status.online && r.status.latencyMs != null && <span className="st-dim st-ms">{r.status.latencyMs} ms</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <StatusFigure services={rows.map((r) => ({ glyph: r.glyph, up: r.status.online }))} />
      </main>

      <footer className="st-foot">
        <span>© 2026 Athion</span>
        <a href="https://athion.me/privacy">Privacy</a>
        <a href="https://athion.me/terms">Terms</a>
        <span className="st-dim">Checked live; no history is kept.</span>
      </footer>
    </div>
  );
}
