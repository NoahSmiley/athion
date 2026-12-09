"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { SendArrow } from "@/components/oai/icons";
import { PASSWORD_PAGES } from "@/lib/password-pages";

type Dest = { label: string; href: string; keywords: string };

const destinations: Dest[] = [
  { label: "Volumes", href: "/volumes", keywords: "music audiobooks books reader read-along iphone ipad desktop windows mac testflight spotify art bell radio lossless" },
  { label: "Prime", href: "/prime", keywords: "tv apple tvos movies shows films jellyfin watch stream" },
  { label: "Flux", href: "/flux", keywords: "chat voice video discord messages encrypted screen share" },
  { label: "Homelab", href: "/homelab", keywords: "in house self-hosted privacy data cloud hosting rack server" },
  { label: "Prime on the web", href: "https://prime.athion.me", keywords: "watch browser web" },
  { label: "Activate a TV", href: "/activate", keywords: "code apple tv sign in device" },
  { label: "Service status", href: "https://status.athion.me", keywords: "up down outage uptime status" },
  { label: "Settings", href: "/settings", keywords: "account password profile name email" },
  { label: "Privacy", href: "/privacy", keywords: "data policy delete" },
];

const prompts = [
  "Listen to an audiobook",
  "Play an album in lossless",
  "Watch a film on the Apple TV",
  "Read along with the narrator",
  "Sign in to Prime on a TV",
  "Check whether everything is up",
  "Find out why Athion hosts everything itself",
  "Join a Flux voice room",
];

const defaultChips = [
  { label: "Listen with Volumes", href: "/volumes" },
  { label: "Watch on Prime", href: "/prime" },
  { label: "Flux", href: "/flux" },
  { label: "The homelab", href: "/homelab" },
];

const chipClass =
  "transition ease-curve-a duration-250 border-primary-12 hover:bg-primary-4 whitespace-nowrap text-cta flex h-10 items-center !rounded-full border border-solid bg-transparent px-3 leading-none transition light:shadow-splash-chatpgpt-links";

function rank(d: Dest, q: string) {
  const l = d.label.toLowerCase();
  if (l.startsWith(q)) return 3;
  if (l.includes(q)) return 2;
  return d.keywords.includes(q) ? 1 : 0;
}

// openai.com's hero: centred question, rotating placeholder prompts, the
// send button and outlined chips. Typing turns the chips into matches.
export function Hero() {
  const router = useRouter();
  const ref = useRef<HTMLTextAreaElement>(null);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [more, setMore] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setIndex((i) => (i + 1) % prompts.length), 3000);
    if (window.location.hash === "#search") ref.current?.focus();
    return () => clearInterval(t);
  }, []);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return destinations
      .map((d) => ({ d, r: rank(d, q) }))
      .filter((x) => x.r > 0)
      .sort((a, b) => b.r - a.r)
      .map((x) => x.d);
  }, [query]);

  // Pages that take a password load in full, for their Content-Security-Policy (lib/password-pages.ts).
  const go = (href: string) =>
    href.startsWith("http") || PASSWORD_PAGES.has(href) ? (window.location.href = href) : router.push(href);
  const chips = query.trim()
    ? matches.map((d) => ({ label: d.label, href: d.href }))
    : more
      ? destinations.map((d) => ({ label: d.label, href: d.href }))
      : defaultChips;

  return (
    <div className="max-w-container -mb-20 h-[calc(var(--max-h)-var(--page-top-space,var(--header-h)))] min-h-[400px] w-full px-6 @md:-mb-30 @md:h-[calc(var(--max-h)-40px-var(--page-top-space,var(--header-h)))] @md:px-8 max-h-[700px] [--max-h:80svh]">
      <div className="relative flex size-full flex-col justify-between">
        <div className="flex size-full flex-col justify-center">
          <div className="flex flex-col items-center justify-center transition-opacity duration-short ease-curve-a opacity-100">
            <span className="mx-auto mb-6 text-center text-[28px] leading-[34px] font-semibold tracking-[0.3px]">What can I find for you?</span>
            <div className="@container relative z-40 mx-auto w-full max-w-[768px]">
              <form
                className="relative"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (matches[0]) go(matches[0].href);
                }}
              >
                <label className="relative flex w-full cursor-text flex-col overflow-hidden rounded-2xl border-0 border-solid border-[rgba(13,13,13,0.05)] py-4 ps-4 pe-[52px] @md:rounded-3xl dark:bg-primary-4 light:bg-secondary-100 light:shadow-splash-chatpgpt-input">
                  <div className="sr-only">Search Athion</div>
                  {!query && (
                    <div className="pointer-events-none absolute inset-s-0 top-0 min-h-6 w-full px-4 pt-4 text-primary-60 select-none text-p2 text-base!">
                      <div className="transition-transform ease-in-out duration-500" style={{ transform: `translateY(-${index}lh)` }}>
                        {prompts.map((p, i) => (
                          <div key={p} className={`truncate transition-opacity duration-500${i === index ? "" : " opacity-0"}`}>
                            {p}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <textarea
                    id="athion-search"
                    ref={ref}
                    className="w-full resize-none bg-transparent text-p2 text-base! placeholder:text-primary-60 focus:outline-none"
                    rows={3}
                    value={query}
                    onChange={(e) => setQuery(e.target.value.replace(/\n/g, ""))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (matches[0]) go(matches[0].href);
                      }
                    }}
                  />
                </label>
                <div className="absolute inset-e-3 bottom-3 mt-auto flex justify-end">
                  <button
                    className="relative flex size-9 items-center justify-center rounded-full bg-primary-100 p-0 text-secondary-100 transition-colors hover:opacity-70 disabled:bg-primary-4 disabled:text-primary-44 disabled:hover:opacity-100"
                    type="submit"
                    disabled={!matches.length}
                    aria-label="Open"
                  >
                    <SendArrow />
                  </button>
                </div>
              </form>
              <div className="mt-6 w-full @md:min-h-24">
                <div className="flex flex-wrap justify-center gap-2 mx-auto w-full @sm:max-w-[670px]">
                  {chips.map((c) => (
                    <a key={c.href} className={chipClass} href={c.href}>
                      <span className="relative text-primary-60">{c.label}</span>
                    </a>
                  ))}
                  {!query.trim() && !more && (
                    <button
                      type="button"
                      onClick={() => setMore(true)}
                      className="transition duration-short ease-curve-a rounded-[2.5rem] text-nowrap min-h-8 flex items-center justify-center gap-[0.3em] text-cta focus:outline outline-offset-2 h-[2.5rem] border-primary-12 hover:bg-primary-4 whitespace-nowrap text-cta flex h-10 items-center !rounded-full border border-solid bg-transparent px-3 leading-none transition rounded-full text-primary-60! light:shadow-splash-chatpgpt-links text-primary-100 hover:text-primary-60 disabled:text-primary-44 focus:outline-none focus-visible:outline-primary-44 px-0 !rounded"
                    >
                      <span className="relative">More</span>
                    </button>
                  )}
                  {query.trim() && !matches.length && <span className="relative text-cta text-primary-60 flex h-10 items-center">Nothing matches that yet</span>}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
