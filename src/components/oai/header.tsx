"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowOut, Sprite } from "@/components/oai/icons";
import { AthionMark } from "@/components/brand/mark";

export type HeaderUser = { id: string; username?: string | null; displayName?: string | null; role?: string | null } | null;

const nav = [
  { label: "Volumes", href: "/volumes" },
  { label: "Prime", href: "/prime" },
  { label: "Flux", href: "/flux" },
  { label: "Homelab", href: "/homelab" },
  { label: "Status", href: "https://status.athion.me", external: true },
];

const pill =
  "transition duration-short ease-curve-a rounded-[2.5rem] text-nowrap min-h-8 flex items-center justify-center gap-[0.3em] text-cta focus:outline outline-offset-2 h-[2.5rem] !text-cta !leading-none !h-9 !min-h-0 !py-0 !px-5";
const textButton =
  "transition duration-short ease-curve-a rounded-[2.5rem] text-nowrap min-h-8 flex items-center justify-center gap-[0.3em] text-cta focus:outline outline-offset-2 h-[2.5rem] flex !text-cta !leading-none !h-9 !min-h-0 !py-0 !px-5 [&_svg]:size-3 md:px-3.5! [&_svg]:size-3 focus-visible:outline-2 focus-visible:outline-solid text-primary-100 hover:text-primary-60 disabled:text-primary-44 focus:outline-none focus-visible:outline-primary-44 px-0 !rounded";
const iconButton =
  "ease-curve-a disabled:text-gray-40 items-center justify-center outline-offset-2 duration-200 focus-visible:outline focus-visible:outline-offset-0 flex rounded-full transition size-10 text-primary-60 focus:outline-primary-44 hover:text-primary-100";

function name(u: NonNullable<HeaderUser>) {
  const v = u.displayName ?? u.username ?? "Account";
  return v.length > 18 ? `${v.slice(0, 17)}…` : v;
}

// openai.com's header, verbatim structure: fixed 64px bar, wordmark, nav list,
// search, then a text button, a grey pill and a white pill. Under the
// nav-desktop breakpoint the list folds into the full-screen drawer.
export function Header({ user }: { user: HeaderUser }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    document.documentElement.style.overflow = open ? "hidden" : "";
  }, [open]);

  const signOut = async () => {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      new BroadcastChannel("auth").postMessage("logout");
      // A full load: signed out, "/" is the door, whose password fields need their own
      // Content-Security-Policy (lib/csp.ts), which a client-side navigation wouldn't bring.
      window.location.assign("/");
    } finally {
      setBusy(false);
    }
  };

  const search = () => {
    if (pathname === "/") {
      const el = document.getElementById("athion-search");
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      (el as HTMLTextAreaElement | null)?.focus({ preventScroll: true });
    } else {
      router.push("/#search");
    }
  };

  // Visitors who aren't signed in only reach the policy and handoff pages;
  // the projects are for members, so the bar shows nothing to open.
  const items = user ? nav : [];

  const current = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header>
      <div
        className="group/header-bar inset-x-0 top-0 flex h-header-h items-start transition-[background-color] motion-reduce:transition-none right-scroll-bar-position z-51 fixed bg-secondary-100 J89EvG_closedHeaderBar"
        data-testid="header-bar"
      >
        <a
          className="transition duration-short ease-curve-a rounded-[2.5rem] text-nowrap min-h-8 flex items-center justify-center gap-[0.3em] text-cta focus:outline outline-offset-2 h-[2.5rem] pointer-events-none absolute inset-s-6 top-header-h z-10 h-auto! min-h-0! px-4! py-2! text-nav-header! leading-none! opacity-0 outline-none! focus-visible:pointer-events-auto focus-visible:opacity-100 md:inset-s-8 bg-primary-4 text-primary-100 px-5 hover:bg-primary-12 disabled:bg-primary-4 disabled:text-primary-60 focus:bg-primary-12 focus:outline-primary-12"
          href="#main"
        >
          Skip to main content
        </a>
        <div className="relative z-10 mx-auto flex h-header-h w-full items-center gap-0 px-6 md:px-8 lg:max-w-container-desktop nav-desktop:gap-4" data-testid="header-row">
          <div className="flex h-full min-w-0 flex-1 items-center gap-5">
            <a
              aria-label="Athion Home"
              className="transition ease-curve-a duration-250 group/header-brand flex h-full shrink-0 items-center py-5 text-primary-100 transition-colors duration-fast focus-visible:outline-none motion-reduce:transition-none"
              href="/"
            >
              <span className="relative inline-flex items-center after:pointer-events-none after:absolute after:-inset-x-1 after:-inset-y-0.5 after:border after:border-transparent after:content-[''] group-focus-visible/header-brand:after:border-primary-44">
                <AthionMark className="athion-mark" />
              </span>
            </a>
            <div className="-me-3 flex h-full min-w-0 flex-1 items-center nav-desktop:me-0">
              <div className="hidden h-full min-w-0 items-center gap-3 nav-desktop:flex">
                <nav
                  aria-label="Main Navigation"
                  className="h-full min-w-0 nav-desktop:-me-6 nav-desktop:mask-[linear-gradient(to_right,black,black_calc(100%-1.5rem),transparent_calc(100%-0.5rem),transparent)] nav-desktop:[-webkit-mask-image:linear-gradient(to_right,black,black_calc(100%-1.5rem),transparent_calc(100%-0.5rem),transparent)] nav-desktop:focus-within:mask-none nav-desktop:focus-within:[-webkit-mask-image:none] rtl:mask-[linear-gradient(to_left,black,black_calc(100%-1.5rem),transparent_calc(100%-0.5rem),transparent)] rtl:[-webkit-mask-image:linear-gradient(to_left,black,black_calc(100%-1.5rem),transparent_calc(100%-0.5rem),transparent)]"
                >
                  <ul className="flex h-full min-w-0 scrollbar-none items-baseline gap-0 overflow-x-hidden whitespace-nowrap [-ms-overflow-style:none] focus-within:overflow-visible nav-desktop:pe-6 [&::-webkit-scrollbar]:hidden [&:has(>li:hover)>li:not(:hover)>*]:text-primary-60 not-has-aria-expanded:[&:has(>li>[aria-current=page])>li:not(:hover)>:not([aria-current=page],:focus-visible)]:text-primary-60">
                    {items.map((item) => (
                      <li key={item.href} className="group/desktop-nav-item relative flex h-full items-center">
                        <a
                          className="transition ease-curve-a duration-250 group/desktop-nav-trigger duration-fast inline-flex h-full items-center transition-colors motion-reduce:transition-none hover:text-primary-100 focus-visible:text-primary-100 focus-visible:outline-none cursor-pointer text-primary-100"
                          href={item.href}
                          aria-current={!item.external && current(item.href) ? "page" : undefined}
                        >
                          <span className="inline-flex items-center px-4 py-0 text-nav-header">
                            <span className="relative inline-flex items-center after:pointer-events-none after:absolute after:-inset-s-1.5 after:-inset-e-1.5 after:top-1/2 after:h-5 after:-translate-y-1/2 after:border after:border-transparent after:content-[''] group-focus-visible/desktop-nav-trigger:after:border-primary-44">
                              {item.label}
                            </span>
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </nav>
              </div>
              <div className="ms-auto flex shrink-0 items-center ps-1 nav-desktop:ms-0 nav-desktop:me-auto">
                <div className="relative z-51">
                  <div className="rounded-full transition duration-short ease-primary delay-200">
                    {user && (
                      <button type="button" className={iconButton} aria-label="Open Search" onClick={search}>
                        <Sprite name="magnifying-glass-lg" size={16} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 items-center nav-desktop:gap-4">
                <div className="hidden items-center gap-2 md:flex">
                  {user ? (
                    <>
                      <a className={textButton} href="/settings">
                        {name(user)}
                      </a>
                      <button
                        type="button"
                        onClick={signOut}
                        disabled={busy}
                        className={`${pill} bg-primary-4 text-primary-100 px-5 hover:bg-primary-12 disabled:bg-primary-4 disabled:text-primary-60 focus:bg-primary-12 focus:outline-primary-12`}
                      >
                        {busy ? "Signing out…" : "Sign out"}
                      </button>
                    </>
                  ) : (
                    <a
                      className={`${pill} bg-primary-4 text-primary-100 px-5 hover:bg-primary-12 disabled:bg-primary-4 disabled:text-primary-60 focus:bg-primary-12 focus:outline-primary-12`}
                      href="/login"
                    >
                      Sign in
                    </a>
                  )}
                  {user && <a
                    href="https://prime.athion.me"
                    className={`${pill} hidden md:inline-flex bg-primary-100 text-secondary-100 px-5 hover:bg-primary-80 disabled:bg-primary-4 disabled:text-primary-60 focus:bg-primary-80 focus:outline-primary-12`}
                  >
                    Open Prime
                    <ArrowOut />
                  </a>}
                </div>
                <button
                  type="button"
                  className={`${iconButton} nav-desktop:hidden`}
                  aria-label={open ? "Close mobile navigation" : "Open mobile navigation"}
                  aria-expanded={open}
                  aria-controls="header-mobile-drawer-panel"
                  onClick={() => setOpen((v) => !v)}
                >
                  {open ? <Sprite name="xmark-lg" size={18} box={16} /> : <Sprite name="sidebar" size={18} box={20} />}
                </button>
              </div>
            </div>
          </div>
        </div>
        <div
          id="header-mobile-drawer-panel"
          role="dialog"
          aria-modal="true"
          aria-hidden={!open}
          inert={!open}
          className={`no-scrollbar ease-curve-out-cubic fixed inset-x-0 top-header-h bottom-0 overscroll-none bg-secondary-100 transition-[clip-path] duration-short motion-reduce:transition-none nav-desktop:hidden overflow-y-auto ${open ? "" : "pointer-events-none"}`}
          style={{ clipPath: open ? "inset(0 0 0 0)" : "inset(0 0 100% 0)" }}
          data-testid="mobile-nav-panel"
        >
          <div className="mx-auto w-full p-6 md:p-8 lg:max-w-container-desktop" data-testid="mobile-nav-scroll-region">
            <div className="grid">
              <div className="col-start-1 row-start-1">
                <div className="">
                  <ul className="space-y-4">
                    {items.map((item) => (
                      <li key={item.href}>
                        <a
                          href={item.href}
                          className="flex flex-row items-center gap-x-[0.3em] w-fit transition ease-curve-a duration-250 [&_svg]:h-auto text-h2 [&_svg]:w-[18px] hover:text-primary-60"
                        >
                          {item.label}
                          {item.external && <ArrowOut width={9} />}
                        </a>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-10 flex flex-wrap items-center gap-2">
                    {user ? (
                      <>
                        <a className={`${pill} bg-primary-4 text-primary-100 px-5 hover:bg-primary-12`} href="/settings">
                          {name(user)}
                        </a>
                        <button type="button" onClick={signOut} className={`${pill} bg-primary-4 text-primary-100 px-5 hover:bg-primary-12`}>
                          Sign out
                        </button>
                      </>
                    ) : (
                      <a className={`${pill} bg-primary-4 text-primary-100 px-5 hover:bg-primary-12`} href="/login">
                        Sign in
                      </a>
                    )}
                    {user && (
                      <a className={`${pill} bg-primary-100 text-secondary-100 px-5 hover:bg-primary-80`} href="https://prime.athion.me">
                        Open Prime
                        <ArrowOut />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
