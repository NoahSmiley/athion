"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PasswordError, checkNewPassword, newPasswordKeys, postJson, preloadPasswordRules } from "@/components/password/client";
import { DROPS_VAULT, PasswordRisks } from "@/components/password/risks";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password-rules";

const input = { width: "100%", fontFamily: "inherit", fontSize: 13, padding: "6px 8px", marginTop: 4, boxSizing: "border-box" as const };

export function RequestForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) {
        setError((await res.json()).error || "Something went wrong");
        setLoading(false);
        return;
      }
      setSuccess(true);
      setLoading(false);
    } catch {
      setError("Something went wrong");
      setLoading(false);
    }
  };

  if (success) {
    return (
      <>
        <h1>Check your email</h1>
        <p className="muted" style={{ marginTop: 4 }}>If an account exists for <b>{email}</b>, we sent a reset link. It expires in 1 hour.</p>
      </>
    );
  }

  return (
    <>
      <h1>Reset password</h1>
      <p className="muted" style={{ marginTop: 4 }}>
        Your Flux messages are locked with your current password, which Athion never has. After a reset by email they
        carry over only through a computer where Flux still has them, once you sign in there with the new password; if
        none has them, they can&apos;t be read anymore.
      </p>
      <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 16 }}>
        {error && <p style={{ color: "#c44", margin: 0 }}>{error}</p>}
        <div>
          <label className="muted" style={{ fontSize: 11 }}>Email</label>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" style={input} />
        </div>
        <button type="submit" disabled={loading} style={{ fontFamily: "inherit", fontSize: 13, padding: "6px 12px", cursor: "pointer", marginTop: 4, alignSelf: "flex-start" }}>
          {loading ? "Sending..." : "Send reset link"}
        </button>
        <p className="muted" style={{ margin: 0, fontSize: 11 }}>
          <Link href="/login">Back to sign in</Link>
        </p>
      </form>
    </>
  );
}

type Whose = { email: string; username: string | null };

export function ConfirmForm({ token }: { token: string }) {
  const router = useRouter();
  const [whose, setWhose] = useState<Whose | null>(null);
  const [gone, setGone] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Whose link it is, while it still works: the page names the account, and the rules keep its
  // username and email out of the new password.
  useEffect(() => {
    preloadPasswordRules();
    postJson("/api/auth/reset-password/check", { token })
      .then((r) => {
        if (r.ok && r.body && typeof r.body.email === "string") setWhose({ email: r.body.email, username: (r.body.username as string | null) ?? null });
        else setGone(String(r.body?.error ?? "This link has expired or was already used. Ask for a new one."));
      })
      .catch(() => setGone("Something went wrong. Reload the page."));
  }, [token]);

  if (gone) {
    return (
      <>
        <h1>Link expired</h1>
        <p className="muted">{gone}</p>
        <p className="muted" style={{ fontSize: 11 }}>
          <Link href="/reset-password">Send a new link</Link>
        </p>
      </>
    );
  }
  if (!whose) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password !== confirm) { setError("Passwords don't match"); return; }
    setLoading(true);
    try {
      const rules = await checkNewPassword(password, whose);
      if (!rules.ok) { setError(rules.message); setLoading(false); return; }
      const { credentials } = await newPasswordKeys(password);
      const res = await postJson("/api/auth/reset-password/confirm", { token, ...credentials });
      if (!res.ok) {
        setError(String(res.body?.error ?? "Something went wrong"));
        setLoading(false);
        return;
      }
      router.push("/login?reset=1");
    } catch (err) {
      setError(err instanceof PasswordError ? err.message : "Something went wrong");
      setLoading(false);
    }
  };

  return (
    <>
      <h1>Set a new password</h1>
      <p className="muted" style={{ marginTop: 4 }}>For {whose.email}.</p>
      <p style={{ marginTop: 12 }}>{DROPS_VAULT}</p>
      <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 16 }}>
        {error && <p role="alert" style={{ color: "#c44", margin: 0 }}>{error}</p>}
        <input type="email" autoComplete="username" value={whose.email} readOnly hidden />
        <div>
          <label className="muted" style={{ fontSize: 11 }}>New password</label>
          <input type="password" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`} value={password} onChange={(e) => setPassword(e.target.value)} style={input} />
        </div>
        <div>
          <label className="muted" style={{ fontSize: 11 }}>Confirm new password</label>
          <input type="password" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} style={input} />
        </div>
        <button type="submit" disabled={loading} style={{ fontFamily: "inherit", fontSize: 13, padding: "6px 12px", cursor: "pointer", marginTop: 4, alignSelf: "flex-start" }}>
          {loading ? "Saving..." : "Update password"}
        </button>
        <p className="muted" style={{ margin: 0, fontSize: 11 }}>
          <Link href="/login">Back to sign in</Link>
        </p>
      </form>
      <PasswordRisks className="muted" style={{ marginTop: 24, fontSize: 12 }} />
    </>
  );
}
