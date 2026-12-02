"use client";

import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";
import { ArrowUp } from "@/components/site/icons";

type Destination = { label: string; detail: string; href: string; keywords: string };

const destinations: Destination[] = [
  { label: "Volumes", detail: "Music, audiobooks and books", href: "/volumes", keywords: "music audiobooks books reader read-along iphone ipad desktop windows testflight spotify art bell radio" },
  { label: "Prime", detail: "Movies and shows on Apple TV", href: "/prime", keywords: "tv apple tvos movies shows films jellyfin watch stream" },
  { label: "Flux", detail: "Encrypted group chat", href: "/flux", keywords: "chat voice video discord messages encrypted screen share" },
  { label: "Homelab", detail: "The rack behind Athion", href: "/homelab", keywords: "rack server proxmox network unifi hardware self-hosted" },
  { label: "Prime on the web", detail: "prime.athion.me", href: "https://prime.athion.me", keywords: "watch browser web" },
  { label: "Activate a TV", detail: "Enter the code on your TV", href: "/activate", keywords: "code apple tv sign in device" },
  { label: "Service status", detail: "status.athion.me", href: "https://status.athion.me", keywords: "up down outage uptime" },
  { label: "Rack plan", detail: "3D cabinet and cable schedule", href: "/rack", keywords: "cables ports 3d plan" },
  { label: "Log in", detail: "Your Athion account", href: "/login", keywords: "sign in account password" },
  { label: "Create account", detail: "With an access code", href: "/signup", keywords: "sign up invite join register" },
  { label: "Privacy", detail: "What Athion stores", href: "/privacy", keywords: "data policy delete" },
];

const chips = [
  { label: "Listen with Volumes", href: "/volumes" },
  { label: "Watch on Prime", href: "/prime" },
  { label: "Flux", href: "/flux" },
  { label: "The homelab", href: "/homelab" },
  { label: "Service status", href: "https://status.athion.me" },
];

function score(d: Destination, q: string): number {
  const label = d.label.toLowerCase();
  if (label.startsWith(q)) return 3;
  if (label.includes(q)) return 2;
  return `${d.detail} ${d.keywords}`.toLowerCase().includes(q) ? 1 : 0;
}

// The openai.com hero, with the prompt box turned into a jump-to box for
// everything on athion.me.
export function HeroSearch() {
  const router = useRouter();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return destinations
      .map((d) => ({ d, s: score(d, q) }))
      .filter((r) => r.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 6)
      .map((r) => r.d);
  }, [query]);

  const go = (href: string) => {
    if (href.startsWith("http")) window.location.href = href;
    else router.push(href);
  };

  const submit = () => {
    const target = results[active] ?? results[0];
    if (target) go(target.href);
  };

  return (
    <section className="hero">
      <h1 className="hero-title">What would you like to open?</h1>
      <form
        className="hero-form"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label className="hero-box">
          <span className="sr-only">Search Athion</span>
          <textarea
            rows={2}
            value={query}
            placeholder="Search Athion: try “audiobooks” or “Apple TV”"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            onChange={(e) => {
              setQuery(e.target.value.replace(/\n/g, ""));
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submit();
              } else if (e.key === "ArrowDown" && results.length) {
                e.preventDefault();
                setActive((i) => (i + 1) % results.length);
              } else if (e.key === "ArrowUp" && results.length) {
                e.preventDefault();
                setActive((i) => (i - 1 + results.length) % results.length);
              } else if (e.key === "Escape") {
                setQuery("");
              }
            }}
          />
          <button type="submit" className="hero-send" aria-label="Open" disabled={!results.length}>
            <ArrowUp />
          </button>
        </label>

        {results.length > 0 && (
          <ul id={listId} className="hero-results" role="listbox">
            {results.map((d, i) => (
              <li key={d.href} role="option" aria-selected={i === active}>
                <a
                  href={d.href}
                  onMouseEnter={() => setActive(i)}
                  onClick={(e) => {
                    e.preventDefault();
                    go(d.href);
                  }}
                >
                  <span>{d.label}</span>
                  <span className="hero-result-detail">{d.detail}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </form>

      <div className="hero-chips">
        {chips.map((chip) => (
          <a key={chip.href} href={chip.href} className="chip">
            {chip.label}
          </a>
        ))}
      </div>
    </section>
  );
}
