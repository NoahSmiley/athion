"use client";

import { useEffect, useState } from "react";
import { checkFirstPassword, chooseFirstPassword, takeFragmentToken, type Account } from "@/components/first-password";
import { PasswordError, checkNewPassword, newPasswordKeys, preloadPasswordRules } from "@/components/password/client";
import { PasswordRisks } from "@/components/password/risks";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password-rules";

const input = { width: "100%", fontFamily: "inherit", fontSize: 13, padding: "6px 8px", marginTop: 4, boxSizing: "border-box" as const };
const button = { fontFamily: "inherit", fontSize: 13, padding: "6px 12px", cursor: "pointer", marginTop: 4, alignSelf: "flex-start" as const };

type Phase =
  | { kind: "reading" }
  | { kind: "choose"; token: string; account: Account }
  | { kind: "done"; account: Account }
  | { kind: "closed"; message: string };

const GONE = "This link no longer works. Open it again from Flux, or ask for a new code.";

export function ChooseForm() {
  const [phase, setPhase] = useState<Phase>({ kind: "reading" });
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = takeFragmentToken("t");
    if (!token) {
      setPhase({ kind: "closed", message: GONE });
      return;
    }
    preloadPasswordRules();
    void checkFirstPassword(token).then((r) =>
      setPhase(r.ok ? { kind: "choose", token, account: r.account } : { kind: "closed", message: r.error }),
    );
  }, []);

  if (phase.kind === "reading") return null;
  if (phase.kind === "closed") return <p className="muted">{phase.message}</p>;
  if (phase.kind === "done") {
    return (
      <>
        <p className="muted">You&apos;re signed in to Athion as {phase.account.email}. Volumes and Prime take the same password.</p>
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
      const rules = await checkNewPassword(password, { email: phase.account.email, username: phase.account.username });
      if (!rules.ok) {
        setBusy(false);
        setError(rules.message);
        return;
      }
      const { credentials } = await newPasswordKeys(password);
      const r = await chooseFirstPassword(phase.token, credentials);
      setBusy(false);
      if (r.ok) setPhase({ kind: "done", account: r.account });
      else if (r.reason === "invalid" || r.reason === "has_password") setPhase({ kind: "closed", message: r.error });
      else setError(r.error);
    } catch (err) {
      setBusy(false);
      setError(err instanceof PasswordError ? err.message : "Something went wrong. Try again.");
    }
  };

  return (
    <>
      <p className="muted">For {phase.account.email}. You&apos;ll use it to sign in to Athion, Flux, Volumes and Prime.</p>
      <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 16 }}>
        {error && (
          <p role="alert" style={{ color: "#c44", margin: 0 }}>
            {error}
          </p>
        )}
        <input type="email" autoComplete="username" value={phase.account.email} readOnly hidden />
        <div>
          <label className="muted" style={{ fontSize: 11 }} htmlFor="first-password">
            Password
          </label>
          <input
            id="first-password"
            type="password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            autoFocus
            autoComplete="new-password"
            placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={input}
          />
        </div>
        <button type="submit" disabled={busy} style={button}>
          {busy ? "Saving…" : "Choose password"}
        </button>
      </form>
      <PasswordRisks className="muted" style={{ marginTop: 24, fontSize: 12 }} />
    </>
  );
}
