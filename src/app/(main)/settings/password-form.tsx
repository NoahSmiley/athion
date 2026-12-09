"use client";

import { useState } from "react";
import { PasswordError, checkNewPassword, keysFor, newPasswordKeys, postJson, preloadPasswordRules } from "@/components/password/client";
import { DROPS_VAULT, PasswordRisks } from "@/components/password/risks";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password-rules";

const input: React.CSSProperties = { width: "100%", fontFamily: "inherit", fontSize: 13, padding: "6px 8px", marginTop: 4, boxSizing: "border-box" };

// Changing the password, all in the page: the current password derives the old webKey (which
// Athion checks); the new one, checked against the rules, derives a new webKey and fluxKey with a
// fresh salt, of which Athion gets the webKey and the fluxKey's hash. Athion then drops the Flux DM
// vault (it was sealed under the old password); each Flux computer moves its keys under the new one.
export function PasswordForm({ email, username }: { email: string; username: string | null }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setDone(false);
    if (next !== again) return setError("The new passwords don't match.");
    if (next.normalize("NFKC") === current.normalize("NFKC")) return setError("That's your current password. Choose a new one.");
    setBusy(true);
    try {
      const rules = await checkNewPassword(next, { email, username });
      if (!rules.ok) throw new PasswordError(rules.message);
      const old = await keysFor(email, current);
      const fresh = await newPasswordKeys(next);
      let r = await postJson("/api/me/password", { oldAuthKey: old.webKey, ...fresh.credentials });
      // An account from before Athion stopped receiving passwords: the current one is sent this once.
      if (r.status === 409 && r.body?.upgrade) r = await postJson("/api/me/password", { password: current, ...fresh.credentials });
      if (!r.ok) throw new PasswordError(String(r.body?.error ?? "Couldn't change your password."));
      setCurrent("");
      setNext("");
      setAgain("");
      setDone(true);
    } catch (err) {
      setError(err instanceof PasswordError ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <p className="muted" style={{ fontSize: 12, marginTop: 0 }}>{DROPS_VAULT}</p>
      <form onSubmit={submit} onFocus={preloadPasswordRules} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <input type="text" autoComplete="username" value={email} readOnly hidden />
        <label>
          <span className="muted" style={{ fontSize: 11 }}>Current password</span>
          <input type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} style={input} />
        </label>
        <label>
          <span className="muted" style={{ fontSize: 11 }}>New password</span>
          <input
            type="password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            autoComplete="new-password"
            placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
            value={next}
            onChange={(e) => setNext(e.target.value)}
            style={input}
          />
        </label>
        <label>
          <span className="muted" style={{ fontSize: 11 }}>New password again</span>
          <input type="password" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} style={input} />
        </label>
        {error && <p role="alert" style={{ color: "#c44", fontSize: 12, margin: 0 }}>{error}</p>}
        {done && <p role="status" className="muted" style={{ fontSize: 12, margin: 0 }}>Password changed, and athion.me signed out everywhere else. Sign in on your Flux computers with the new one.</p>}
        <div>
          <button type="submit" disabled={busy} style={{ padding: "6px 12px" }}>
            {busy ? "Changing…" : "Change password"}
          </button>
        </div>
      </form>
      <PasswordRisks className="muted" style={{ marginTop: 16, fontSize: 12 }} />
    </>
  );
}
