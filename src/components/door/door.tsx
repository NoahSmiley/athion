"use client";

import { useEffect, useRef, useState } from "react";
import { SendArrow } from "@/components/oai/icons";
import { platformOf, type Platform } from "@/lib/platform";

// The front door: one panel that introduces Athion with a discreet way in for
// people holding an invitation, opens an accepted invitation into the account
// form, signs a member in, or greets a new member by number. The landing page,
// /signup and /login all render it, so they are the same place. The same field
// takes a setup code (12 digits, from the owner, for an account he made): its
// member chooses a password and is signed in, or downloads Flux and types the
// same code there (checking it here doesn't use it up).

export type DoorMode = "code" | "join" | "claim" | "signin" | "welcome";

type Invite = { code: string; from: string | null; expiresAt: string };
type Claim = { code: string; name: string | null; email: string };

/** A setup code rather than an invitation: 12 digits, spaces and dashes aside (lib/setup-codes.ts). */
const isSetupCode = (value: string) => /^\d{12}$/.test(value.replace(/[\s-]/g, ""));

const NAMES: Record<string, string> = { "/volumes": "Volumes", "/prime": "Prime", "/flux": "Flux", "/homelab": "the homelab" };
const PRIME_HOSTS = new Set(["prime.athion.me", "labs.athion.me"]);

function safeTarget(redirect: string | null): string {
  if (!redirect) return "/";
  try {
    const u = new URL(redirect);
    return u.protocol === "https:" && PRIME_HOSTS.has(u.hostname) ? redirect : "/";
  } catch {
    return redirect.startsWith("/") && !redirect.startsWith("//") ? redirect : "/";
  }
}

function until(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric" });
}

function Arrow() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path fill="currentColor" d="M6.9 2.15a.6.6 0 0 1 .85 0l3.4 3.43a.6.6 0 0 1 0 .84l-3.4 3.43a.6.6 0 1 1-.85-.84L9.27 6.6H1.4a.6.6 0 0 1 0-1.2h7.87L6.9 2.99a.6.6 0 0 1 0-.84Z" />
    </svg>
  );
}

export function Door({
  mode: initialMode,
  code: initialCode = "",
  redirect = null,
  reset = false,
  open: initiallyOpen = false,
}: {
  mode: DoorMode;
  code?: string;
  redirect?: string | null;
  reset?: boolean;
  open?: boolean; // show the code field straight away instead of the quiet link
}) {
  const [mode, setMode] = useState<DoorMode>(initialMode);
  const [open, setOpen] = useState(initiallyOpen || !!initialCode);
  const [code, setCode] = useState(initialCode);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [claim, setClaim] = useState<Claim | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);
  const [seat, setSeat] = useState<number | null>(null);
  // Read after mounting, so the server's render and the browser's first one agree.
  const [platform, setPlatform] = useState<Platform | null>(null);
  useEffect(() => setPlatform(platformOf(navigator.userAgent)), []);
  const codeRef = useRef<HTMLInputElement>(null);
  const firstRef = useRef<HTMLInputElement>(null);
  const checked = useRef(false);

  const fail = (message: string) => {
    setError(message);
    setBusy(false);
    setShake((n) => n + 1);
  };

  const check = async (value: string) => {
    const c = value.trim();
    if (!c) return codeRef.current?.focus();
    setBusy(true);
    setError("");
    try {
      if (isSetupCode(c)) {
        const r = await fetch("/api/auth/setup-code/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: c }) });
        const d = await r.json();
        if (!r.ok) return fail(d.error ?? "That code isn't right.");
        setClaim({ code: c, name: d.name, email: d.email });
        setBusy(false);
        setMode("claim");
        window.dispatchEvent(new Event("athion:unlock"));
        return;
      }
      const r = await fetch("/api/auth/invite", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: c }) });
      const d = await r.json();
      if (!r.ok) return fail(d.error ?? "That code isn't valid.");
      setInvite({ code: c, from: d.from, expiresAt: d.expiresAt });
      setBusy(false);
      setMode("join");
      window.dispatchEvent(new Event("athion:unlock"));
    } catch {
      fail("Something went wrong. Try again.");
    }
  };

  // An invitation link (/signup?code=...) opens straight onto the check.
  useEffect(() => {
    if (initialCode && initialMode === "code" && !checked.current) {
      checked.current = true;
      void check(initialCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // "I have an invitation" further down the page brings the visitor back up.
  useEffect(() => {
    const knock = () => {
      setMode("code");
      setOpen(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
      window.setTimeout(() => codeRef.current?.focus({ preventScroll: true }), 450);
    };
    window.addEventListener("athion:knock", knock);
    return () => window.removeEventListener("athion:knock", knock);
  }, []);

  useEffect(() => {
    if (mode === "join" || mode === "claim" || mode === "signin") firstRef.current?.focus({ preventScroll: true });
    setError("");
  }, [mode]);

  const choose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claim) return setMode("code");
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/auth/setup-code/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: claim.code, password }),
      });
      const d = await r.json();
      if (!r.ok) return fail(d.error ?? "Couldn't sign you in.");
      setSeat(typeof d.memberNumber === "number" ? d.memberNumber : null);
      setName(d.name ?? claim.name ?? "");
      setBusy(false);
      setMode("welcome");
    } catch {
      fail("Something went wrong. Try again.");
    }
  };

  useEffect(() => {
    if (open && mode === "code" && !initialCode) codeRef.current?.focus({ preventScroll: true });
  }, [open, mode, initialCode]);

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invite) return setMode("code");
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, displayName: name, inviteCode: invite.code }),
      });
      const d = await r.json();
      if (!r.ok) return fail(d.error ?? "Couldn't create the account.");
      setSeat(typeof d.memberNumber === "number" ? d.memberNumber : null);
      setBusy(false);
      setMode("welcome");
      window.dispatchEvent(new Event("athion:unlock"));
    } catch {
      fail("Something went wrong. Try again.");
    }
  };

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
      const d = await r.json();
      if (!r.ok) return fail(d.error ?? "Couldn't sign in.");
      window.dispatchEvent(new Event("athion:unlock"));
      // A hard navigation so the shell re-reads the session.
      window.setTimeout(() => (window.location.href = safeTarget(redirect)), 380);
    } catch {
      fail("Something went wrong. Try again.");
    }
  };

  const first = (name.trim().split(/\s+/)[0] || "").slice(0, 40);
  const going = redirect ? NAMES[redirect.replace(/\/$/, "")] : undefined;

  return (
    <div className="door-panel" data-mode={mode}>
      {mode === "code" && (
        <>
          <h1 className="door-title door-line">
            <span>Private software</span> for everyday life.
          </h1>
          {open ? (
            <>
              <form
                className="door-code"
                key={shake}
                data-shake={shake > 0 && !!error}
                onSubmit={(e) => {
                  e.preventDefault();
                  void check(code);
                }}
              >
                <label className="sr-only" htmlFor="door-code">
                  Invitation code
                </label>
                <input
                  id="door-code"
                  ref={codeRef}
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value.replace(/\s/g, ""));
                    setError("");
                  }}
                  placeholder="Invitation code"
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={64}
                  aria-invalid={!!error}
                  aria-describedby="door-status"
                />
                <button type="submit" disabled={busy || !code.trim()} aria-label="Continue">
                  {busy ? <span className="door-spin" aria-hidden="true" /> : <SendArrow />}
                </button>
              </form>
              <p id="door-status" className="door-status" role="status" aria-live="polite">
                {error || " "}
              </p>
            </>
          ) : (
            <button type="button" className="door-quiet" onClick={() => setOpen(true)}>
              I have an invitation
              <Arrow />
            </button>
          )}
        </>
      )}

      {mode === "join" && invite && (
        <>
          <p className="door-eyebrow">Invitation</p>
          <h1 className="door-title door-title-sm">{invite.from ? `${invite.from} invited you.` : "You've been invited."}</h1>
          <p className="door-lede">This invitation is yours until {until(invite.expiresAt)} and can be used once.</p>
          <form className="door-form" onSubmit={join}>
            <label>
              <span>Name</span>
              <input ref={firstRef} required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            </label>
            <label>
              <span>Email</span>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </label>
            <label>
              <span>Password</span>
              <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" placeholder="At least 8 characters" />
            </label>
            <p className="door-status" role="status" aria-live="polite">
              {error || " "}
            </p>
            <button type="submit" className="door-primary" disabled={busy}>
              {busy ? "Preparing your account…" : "Accept invitation"}
            </button>
            <p className="door-fine">What you play, read and watch belongs to you. Nothing you do is shown to anyone else.</p>
          </form>
        </>
      )}

      {mode === "claim" && claim && (
        <>
          <h1 className="door-title door-title-sm">{claim.name ? `Welcome, ${claim.name}.` : "Welcome."}</h1>
          <p className="door-lede">Choose a password for {claim.email}.</p>
          <form className="door-form" onSubmit={choose}>
            <input type="email" autoComplete="username" value={claim.email} readOnly hidden />
            <label>
              <span>Password</span>
              <input
                ref={firstRef}
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="At least 8 characters"
              />
            </label>
            <p className="door-status" role="status" aria-live="polite">
              {error || " "}
            </p>
            <button type="submit" className="door-primary" disabled={busy}>
              {busy ? "Signing in…" : "Continue"}
            </button>
          </form>
          <p className="door-fine door-flux">
            Here for Flux?{" "}
            {platform ? (
              <a href={`/download/flux/${platform}`}>Download it for {platform === "mac" ? "Mac" : "Windows"}</a>
            ) : (
              <>
                Download it for <a href="/download/flux/mac">Mac</a> or <a href="/download/flux/windows">Windows</a>
              </>
            )}
            , then type this same code when it opens. No password needed.
          </p>
        </>
      )}

      {mode === "welcome" && (
        <>
          {seat && <p className="door-seat">Member No. {String(seat).padStart(3, "0")}</p>}
          <h1 className="door-title">{first ? `Welcome, ${first}.` : "Welcome."}</h1>
          <p className="door-lede">Everything is ready for you.</p>
          <a className="door-primary door-enter" href="/">
            Enter Athion
          </a>
        </>
      )}

      {mode === "signin" && (
        <>
          <h1 className="door-title door-title-sm">Welcome back.</h1>
          <p className="door-lede">{reset ? "Your password has been updated." : going ? `Sign in to continue to ${going}.` : "Sign in to Athion."}</p>
          <form className="door-form" onSubmit={signIn}>
            <label>
              <span>Email</span>
              <input ref={firstRef} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </label>
            <label>
              <span>Password</span>
              <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </label>
            <p className="door-status" role="status" aria-live="polite">
              {error || " "}
            </p>
            <button type="submit" className="door-primary" disabled={busy}>
              {busy ? "Signing in…" : "Sign in"}
            </button>
            <p className="door-alt">
              <a href="/reset-password">Forgot password?</a>
              <span aria-hidden="true"> · </span>
              <button type="button" onClick={() => { setMode("code"); setOpen(true); }}>
                I have an invitation
              </button>
            </p>
          </form>
        </>
      )}
    </div>
  );
}
