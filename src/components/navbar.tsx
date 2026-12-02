"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowUpRight, MenuIcon } from "@/components/site/icons";

type NavUser = {
  id: string;
  username?: string | null;
  displayName?: string | null;
  role?: string | null;
};

const links = [
  { label: "Volumes", href: "/volumes" },
  { label: "Prime", href: "/prime" },
  { label: "Flux", href: "/flux" },
  { label: "Homelab", href: "/homelab" },
  { label: "Status", href: "https://status.athion.me", external: true },
];

function accountLabel(user: NavUser): string {
  const value = user.displayName ?? user.username ?? "Account";
  return value.length > 18 ? `${value.slice(0, 17)}…` : value;
}

// The site header, laid out like openai.com's: wordmark, section links, and
// pill actions on the right. Under 1024px it collapses to a menu button.
export function Navbar({ initialUser = null }: { initialUser?: NavUser | null } = {}) {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    document.documentElement.classList.toggle("menu-open", open);
    return () => document.documentElement.classList.remove("menu-open");
  }, [open]);

  const logout = async () => {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      new BroadcastChannel("auth").postMessage("logout");
      router.push("/");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const isAdmin = initialUser?.role === "founder" || initialUser?.role === "admin";
  const isFounder = initialUser?.role === "founder";

  const actions = initialUser ? (
    <>
      {isAdmin && (
        <Link href="/invites" className="site-text-action">Access codes</Link>
      )}
      {isFounder && (
        <Link href="/admin/members" className="site-text-action">Accounts</Link>
      )}
      <button type="button" className="site-text-action" onClick={logout} disabled={busy}>
        {busy ? "Signing out…" : "Sign out"}
      </button>
      <Link href="/settings" className="pill pill-fill">{accountLabel(initialUser)}</Link>
      <a href="https://prime.athion.me" className="pill pill-white">
        Open Prime <ArrowUpRight />
      </a>
    </>
  ) : (
    <>
      <Link href="/login" className="pill pill-fill">Log in</Link>
      <Link href="/signup" className="pill pill-white">Create account</Link>
    </>
  );

  return (
    <header className="site-header">
      <div className="site-header-bar">
        <Link href="/" className="site-logo" aria-label="Athion home">Athion</Link>

        <nav className="site-nav" aria-label="Primary">
          <ul>
            {links.map((link) => {
              const active = !link.external && (pathname === link.href || pathname.startsWith(`${link.href}/`));
              return (
                <li key={link.href}>
                  {link.external ? (
                    <a href={link.href} className="site-nav-link">
                      <span>{link.label}</span>
                    </a>
                  ) : (
                    <Link href={link.href} className="site-nav-link" aria-current={active ? "page" : undefined}>
                      <span>{link.label}</span>
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="site-actions">{actions}</div>

        <button
          type="button"
          className="site-menu-button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <MenuIcon open={open} />
        </button>
      </div>

      {open && (
        <div className="site-menu-panel">
          <ul className="site-menu-links">
            {links.map((link) => (
              <li key={link.href}>
                {link.external ? (
                  <a href={link.href}>{link.label}</a>
                ) : (
                  <Link href={link.href}>{link.label}</Link>
                )}
              </li>
            ))}
          </ul>
          <div className="site-menu-actions">{actions}</div>
        </div>
      )}
    </header>
  );
}
