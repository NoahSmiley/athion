"use client";

import { useEffect, useRef, useState } from "react";
import { SendArrow } from "@/components/oai/icons";

// The front door: one panel that is either asking for an invitation code,
// opening an accepted invitation into the account form, signing a member in,
// or greeting a new member by number. Used by the landing page, /signup and
// /login so all three are the same place.

export type DoorMode = "code" | "join" | "signin" | "welcome";

type Invite = { code: string; from: string | null; expiresAt: string };

const NAMES: Record<string, string> = { "/volumes": "Volumes", "/prime": "Prime", "/flux": "Flux", "/homelab": "The homelab" };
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

export function Door({
  mode: initialMode,
  code: initialCode = "",
  redirect = null,
  members,
  reset = false,
}: {
  mode: DoorMode;
  code?: string;
  redirect?: string | null;
  members: string | null; // "four", spelled out by the server; null if unknown
  reset?: boolean;
}) {
  const [mode, setMode] = useState<DoorMode>(initialMode);
  const [code, setCode] = useState(initialCode);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);
  const [seat, setSeat] = useState<number | null>(null);
  const [nudge, setNudge] = useState<string | null>(null);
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

  // Tiles further down the landing page knock on the door.
  useEffect(() => {
    const knock = (e: Event) => {
      const what = (e as CustomEvent<string>).detail;
      setNudge(what ? `${what} is for members.` : null);
      window.scrollTo({ top: 0, behavior: "smooth" });
      window.setTimeout(() => (mode === "signin" ? firstRef : codeRef).current?.focus({ preventScroll: true }), 450);
    };
    window.addEventListener("athion:knock", knock);
    return () => window.removeEventListener("athion:knock", knock);
  }, [mode]);

  useEffect(() => {
    if (mode === "join" || mode === "signin") firstRef.current?.focus({ preventScroll: true });
    setError("");
  }, [mode]);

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
  const gatedName = redirect ? NAMES[redirect.replace(/\/$/, "")] : undefined;

  return (
    <div className="door-panel" data-mode={mode}>
      {mode === "code" && (
        <>
          <h1 className="door-title">By invitation only.</h1>
          <p className="door-lede">
            Athion is a private library of music, film and books, with apps made for it.{members && ` There are ${members} members.`}
          </p>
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
            <button type="submit" disabled={busy || !code.trim()} aria-label="Open invitation">
              {busy ? <span className="door-spin" aria-hidden="true" /> : <SendArrow />}
            </button>
          </form>
          <p id="door-status" className="door-status" role="status" aria-live="polite">
            {error || nudge || " "}
          </p>
          <p className="door-alt">
            Already a member?{" "}
            <button type="button" onClick={() => setMode("signin")}>
              Sign in
            </button>
          </p>
        </>
      )}

      {mode === "join" && invite && (
        <>
          <p className="door-eyebrow">Invitation accepted</p>
          <h1 className="door-title door-title-sm">{invite.from ? `${invite.from} invited you.` : "You're invited."}</h1>
          <p className="door-lede">This invitation is good until {until(invite.expiresAt)}. It works once.</p>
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
              {busy ? "Opening your account…" : "Accept invitation"}
            </button>
            <p className="door-fine">Your listening, reading and watching stay yours. Nothing you do shows up for anyone else.</p>
          </form>
        </>
      )}

      {mode === "welcome" && (
        <>
          {seat && <p className="door-seat">Member No. {String(seat).padStart(3, "0")}</p>}
          <h1 className="door-title">{first ? `Welcome, ${first}.` : "Welcome."}</h1>
          <p className="door-lede">You&apos;re in. Everything on Athion is open to you now.</p>
          <a className="door-primary door-enter" href="/">
            Enter Athion
          </a>
        </>
      )}

      {mode === "signin" && (
        <>
          <h1 className="door-title door-title-sm">{gatedName ? `${gatedName} is for members.` : "Welcome back."}</h1>
          <p className="door-lede">{reset ? "Password updated. Sign in with your new password." : "Sign in to Athion."}</p>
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
              <button type="button" onClick={() => setMode("code")}>
                Have an invitation?
              </button>
            </p>
          </form>
        </>
      )}
    </div>
  );
}
