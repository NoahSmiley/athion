"use client";

import { useEffect, useRef, useState } from "react";
import { checkFirstPassword, chooseFirstPassword, takeFragmentToken, type Account } from "@/components/first-password";

const input = { width: "100%", fontFamily: "inherit", fontSize: 13, padding: "6px 8px", marginTop: 4, boxSizing: "border-box" as const };
const button = { fontFamily: "inherit", fontSize: 13, padding: "6px 12px", cursor: "pointer", marginTop: 4, alignSelf: "flex-start" as const };

type Outcome = { kind: "confirmed"; as: Account } | { kind: "closed"; message: string };

/** A member who joined with a setup code and has no password yet: the app's token for choosing one (whose, once checked). */
type First = { token: string; account: Account | null };

const triesLeft = (n: number) => (n === 1 ? "You can try once more." : `You can try ${n} more times.`);

// The password step for a re-auth code. Signed in, it asks for that account's password;
// signed out, for the email and password together, so nobody types the password twice.
// A member who joined with a setup code has none: their app opens this page with a token in
// the fragment (#first=…), and they choose a password here instead. It is set with the token,
// which signs the browser in, and then confirms the code through the same password check.
export function ReauthForm({ code, appName, account }: { code: string; appName: string; account: Account | null }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [signedIn, setSignedIn] = useState<Account | null>(account);
  const [first, setFirst] = useState<First | null>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  // The fragment exists only in the browser: the page renders the usual form, and a token turns
  // it into choosing a password straight away, back to the usual form if the token can't.
  useEffect(() => {
    const token = takeFragmentToken("first");
    if (!token) return;
    setFirst({ token, account: null });
    void checkFirstPassword(token).then((r) => {
      setFirst(r.ok ? { token, account: r.account } : null);
      if (!r.ok && r.reason === "has_password") setError(r.error);
    });
  }, []);

  if (outcome?.kind === "confirmed") {
    return (
      <p>
        {account ? "Confirmed." : `Confirmed as ${outcome.as.name} (${outcome.as.email}).`} You can close this tab and go
        back to {appName}.
      </p>
    );
  }
  if (outcome?.kind === "closed") return <p>{outcome.message}</p>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    if (first) {
      const chosen = await chooseFirstPassword(first.token, password);
      if (!chosen.ok) {
        setBusy(false);
        setError(chosen.error);
        // Spent, or a password was chosen meanwhile: the usual form, which asks for it.
        if (chosen.reason === "invalid" || chosen.reason === "has_password") {
          setFirst(null);
          setPassword("");
        }
        return;
      }
      setFirst(null);
      setSignedIn(chosen.account);
    }
    // Signed in now if a password was just chosen: it is checked like anyone's.
    const res = await fetch("/api/auth/ide/reauth", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(signedIn || first ? { code, password } : { code, email, password }),
    }).catch(() => null);
    const body = await res?.json().catch(() => null);
    setBusy(false);
    if (res?.ok && body?.account) {
      setOutcome({ kind: "confirmed", as: body.account });
      return;
    }
    switch (body?.reason) {
      case "too_many_attempts":
        setOutcome({ kind: "closed", message: `Too many wrong passwords, so this link no longer works. Start again from ${appName}.` });
        return;
      case "expired":
        setOutcome({ kind: "closed", message: `This link has expired or was already used. Start again from ${appName}.` });
        return;
      case "no_password":
        setError(`Your account doesn't have a password yet. Set one with Forgot password, then start again from ${appName}.`);
        return;
      case "wrong_password":
        setError(`${body.error} ${triesLeft(body.attemptsLeft)}`);
        setPassword("");
        passwordRef.current?.focus();
        return;
      default:
        setError(body?.error ?? "Something went wrong. Try again.");
    }
  };

  return (
    <>
      {first ? (
        <p className="muted" style={{ marginTop: 16 }}>
          Choose a password{first.account ? ` for ${first.account.email}` : ""}. Athion asks for it whenever you confirm it&apos;s
          you.
        </p>
      ) : (
        signedIn && (
          <p className="muted" style={{ marginTop: 16, fontSize: 12 }}>
            Signed in as {signedIn.name} ({signedIn.email})
          </p>
        )
      )}
      <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 16 }}>
        {error && (
          <p role="alert" style={{ color: "#c44", margin: 0 }}>
            {error}
          </p>
        )}
        {first?.account && <input type="email" autoComplete="username" value={first.account.email} readOnly hidden />}
        {!signedIn && !first && (
          <div>
            <label className="muted" style={{ fontSize: 11 }} htmlFor="reauth-email">
              Email
            </label>
            <input
              id="reauth-email"
              type="email"
              required
              autoFocus
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={input}
            />
          </div>
        )}
        <div>
          <label className="muted" style={{ fontSize: 11 }} htmlFor="reauth-password">
            Password
          </label>
          <input
            id="reauth-password"
            ref={passwordRef}
            type="password"
            required
            minLength={first ? 8 : undefined}
            placeholder={first ? "At least 8 characters" : undefined}
            autoFocus={!!signedIn || !!first}
            autoComplete={first ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={input}
          />
        </div>
        <button type="submit" disabled={busy} style={button}>
          {busy ? "Checking…" : "Confirm"}
        </button>
        {!first && (
          <p className="muted" style={{ margin: 0, fontSize: 11 }}>
            <a href="/reset-password">Forgot password?</a>
          </p>
        )}
      </form>
      {signedIn && !first && (
        <p className="muted" style={{ marginTop: 24 }}>
          Not you? Sign out from the menu above, then open the link again.
        </p>
      )}
    </>
  );
}
