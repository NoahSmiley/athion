"use client";

import { useEffect, useState } from "react";

type Item = { id: string; heading: string };

function useActive(items: Item[]) {
  const [active, setActive] = useState<string | undefined>(undefined);
  const [past, setPast] = useState(false);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = window.innerHeight * 0.3;
      let current: string | undefined;
      for (const item of items) {
        const el = document.getElementById(item.id);
        if (el && el.getBoundingClientRect().top <= line) current = item.id;
      }
      setActive(current);
      const first = items[0] && document.getElementById(items[0].id);
      setPast(!!first && first.getBoundingClientRect().top < window.innerHeight);
    };
    const on = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
    };
  }, [items]);
  return { active, past };
}

const link = "transition ease-curve-a duration-250 block w-full transition-colors focus-visible:outline focus-visible:outline-primary-100";

// openai.com's two contents lists: the sticky column on the left from md up,
// and the collapsible bar pinned under the header on phones.
export function ArticleToc({ items }: { items: Item[] }) {
  const { active, past } = useActive(items);
  const [open, setOpen] = useState(false);
  const current = items.find((i) => i.id === active) ?? items[0];

  return (
    <>
      <nav
        aria-label="Table of contents"
        data-show-toc="true"
        className={`sticky top-header-h z-50 col-span-full -mx-6 h-0 w-[calc(100%+2*(--spacing(6)))] -translate-y-px transition duration-medium md:hidden ${past ? "opacity-100" : "opacity-0"}`}
        inert={!past}
      >
        <div className="relative mx-auto w-(--document-width) border-b border-primary-4 bg-secondary-100">
          <div className="force-show-scrollbars relative mx-auto w-full overflow-auto xl:max-w-container-desktop">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen((v) => !v)}
              className="flex h-toc-button-h w-full px-6 focus-visible:outline focus-visible:outline-offset-0 focus-visible:outline-primary-100 @md:px-8"
            >
              <span className="truncate pe-5 text-xs leading-tight text-primary-100" style={{ alignSelf: "center" }}>
                {current?.heading}
              </span>
            </button>
            <button
              type="button"
              aria-label={open ? "Close table of contents" : "Open table of contents"}
              onClick={() => setOpen((v) => !v)}
              className="absolute inset-e-6 -top-px z-10 focus-visible:outline focus-visible:outline-primary-100 @md:inset-e-8"
              style={{ height: "100%" }}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width={10} fill="none" viewBox="2.219 -0.578 11.563 18.5" aria-hidden="true" className="text-primary-100 transition duration-200 ease-curve-d" style={{ aspectRatio: "10 / 16", transform: open ? "rotate(180deg)" : "rotate(0deg)" }}>
                <path fill="currentColor" d="M12.47 5.72a.75.75 0 1 1 1.06 1.06l-4.764 4.765a1.083 1.083 0 0 1-1.532 0L2.47 6.78a.75.75 0 1 1 1.06-1.06L8 10.19z" style={{ fillOpacity: "1" }} />
              </svg>
            </button>
            <div
              aria-hidden={!open}
              className={`grid overflow-hidden origin-top transition-[grid] duration-short ease-primary motion-reduce:transition-none ${open ? "visible" : "invisible"}`}
              style={{ gridTemplateRows: open ? "1fr" : "0fr" }}
            >
              <div className="max-h-[calc(100dvh-var(--header-h))] min-h-0 overflow-y-auto overscroll-none">
                <ul className="flex w-full flex-col">
                  {items.map((item) => (
                    <li key={item.id}>
                      <div className="relative text-xs leading-tight ms-6">
                        <a
                          aria-current={active === item.id ? "true" : "false"}
                          className={`${link} cursor-pointer py-2.5 pe-6 ${active === item.id ? "text-primary-100" : "text-primary-60 hover:text-primary-100"}`}
                          href={`#${item.id}`}
                          onClick={() => setOpen(false)}
                        >
                          {item.heading}
                        </a>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </nav>
      <div className="pointer-events-none z-10 hidden self-stretch md:col-span-2 md:col-start-1 md:row-start-1 md:-ms-6 md:block">
        <nav
          aria-label="Table of contents"
          className="style-scrollbars style-scrollbars-on-hover top-(--page-top-space) max-h-[calc(100dvh-var(--page-top-space))] overflow-y-auto pb-6 transition-opacity ease-primary motion-reduce:transition-none md:sticky md:ps-6 pointer-events-auto opacity-100 duration-fast"
        >
          <ul className="flex w-full flex-col">
            {items.map((item) => (
              <li key={item.id}>
                <div className="relative text-xs leading-tight">
                  <a
                    aria-current={active === item.id ? "true" : "false"}
                    className={`${link} py-2 ${active === item.id ? "text-primary-100" : "text-primary-60 hover:text-primary-100"}`}
                    href={`#${item.id}`}
                  >
                    {item.heading}
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </>
  );
}

export function Share() {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(window.location.href.split("#")[0]);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        } catch {
          // Clipboard unavailable; nothing to do.
        }
      }}
      className="transition duration-short ease-curve-a rounded-[2.5rem] text-nowrap min-h-8 flex items-center justify-center gap-[0.3em] text-cta focus:outline outline-offset-2 h-[2.5rem] text-primary-100 hover:text-primary-60 disabled:text-primary-44 focus:outline-none focus-visible:outline-primary-44 px-0 !rounded"
    >
      <svg xmlns="http://www.w3.org/2000/svg" width={24} height={17} fill="none" viewBox="0 0 20 20">
        <path fill="currentColor" d="M4.52 7.62a.875.875 0 0 1 1.244 1.232L4.67 9.957l-.003.003c-1.384 1.385-1.421 3.658.147 5.227 1.568 1.568 3.842 1.531 5.227.147l.002-.002 1.107-1.095a.875.875 0 0 1 1.231 1.243l-1.106 1.096c-2.105 2.1-5.485 2.062-7.698-.152s-2.251-5.592-.15-7.697z" style={{ fillOpacity: "1" }} />
        <path fill="currentColor" d="M11.881 6.881A.876.876 0 0 1 13.12 8.12l-5 5a.876.876 0 0 1-1.24-1.24z" style={{ fillOpacity: "1" }} />
        <path fill="currentColor" d="M8.726 3.425c2.105-2.1 5.485-2.063 7.698.15s2.252 5.594.15 7.699L15.48 12.38a.875.875 0 0 1-1.244-1.231l1.095-1.107.003-.002c1.384-1.385 1.421-3.659-.147-5.227s-3.842-1.53-5.227-.147l-.003.003-1.106 1.095a.876.876 0 0 1-1.23-1.244z" style={{ fillOpacity: "1" }} />
      </svg>
      {copied ? "Copied" : "Share"}
    </button>
  );
}
