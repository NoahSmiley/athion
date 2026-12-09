"use client";

import { useEffect, useState } from "react";
import { PasswordError, keysFor, postJson } from "@/components/password/client";

const input = { width: "100%", fontFamily: "inherit", fontSize: 13, padding: "6px 8px", marginTop: 4, boxSizing: "border-box" as const };
const button = { fontFamily: "inherit", fontSize: 13, padding: "6px 12px", cursor: "pointer", marginTop: 4, alignSelf: "flex-start" as const };

type Phase = { kind: "reading" } | { kind: "ask"; token: string; email: string } | { kind: "done" } | { kind: "closed"; message: string };

const GONE = "This link has expired or was already used. Sign in again to get a new one.";

/** The link's token, from the address's fragment (#t=…), read once and taken out of the address bar. */
function takeToken(): string | null {
  const match = /^#t=([A-Za-z0-9_-]{43})$/.exec(window.location.hash);
  if (match) window.history.replaceState(null, "", window.location.pathname + window.location.search);
  return match?.[1] ?? null;
}

// Finishing a sign-in after a password set in Flux (lib/auth/web-key.ts): the emailed link, and the
// password typed once more here. Only the password the link was asked for with finishes it, so a
// link the member didn't ask for does nothing.
export function FinishForm() {
  const [phase, setPhase] = useState<Phase>({ kind: "reading" });
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = takeToken();
    if (!token) {
      setPhase({ kind: "closed", message: GONE });
      return;
    }
    postJson("/api/auth/web-key/check", { token })
      .then((r) =>
        setPhase(
          r.ok && typeof r.body?.email === "string"
            ? { kind: "ask", token, email: r.body.email }
            : { kind: "closed", message: String(r.body?.error ?? GONE) },
        ),
      )
      .catch(() => setPhase({ kind: "closed", message: "Something went wrong. Open the link again." }));
  }, []);

  if (phase.kind === "reading") return null;
  if (phase.kind === "closed") {
    return (
      <>
        <p className="muted">{phase.message}</p>
        <p>
          <a href="/login">Sign in</a>
        </p>
      </>
    );
  }
  if (phase.kind === "done") {
    return (
      <>
        <p>You&apos;re signed in. From now on, athion.me takes this password directly.</p>
        <p>
          <a href="/">Go to Athion</a>
        </p>
      </>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { webKey } = await keysFor(phase.email, password);
      const r = await postJson("/api/auth/web-key/confirm", { token: phase.token, authKey: webKey });
      if (r.ok) {
        setPhase({ kind: "done" });
        return;
      }
      if (r.body?.reason === "gone") setPhase({ kind: "closed", message: String(r.body.error ?? GONE) });
      else setError(String(r.body?.error ?? "Something went wrong. Try again."));
      setPassword("");
    } catch (err) {
      setError(err instanceof PasswordError ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <p className="muted">
        For {phase.email}. Enter the password you set in Flux once more: only the password you signed in with finishes this.
      </p>
      <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 16 }}>
        {error && (
          <p role="alert" style={{ color: "#c44", margin: 0 }}>
            {error}
          </p>
        )}
        <input type="email" autoComplete="username" value={phase.email} readOnly hidden />
        <div>
          <label className="muted" style={{ fontSize: 11 }} htmlFor="finish-password">
            Password
          </label>
          <input
            id="finish-password"
            type="password"
            required
            autoFocus
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={input}
          />
        </div>
        <button type="submit" disabled={busy} style={button}>
          {busy ? "Signing in…" : "Finish signing in"}
        </button>
      </form>
      <p className="muted" style={{ marginTop: 24, fontSize: 12 }}>
        Didn&apos;t ask for this? Close the page: nothing changes unless your password is entered here.
      </p>
    </>
  );
}
