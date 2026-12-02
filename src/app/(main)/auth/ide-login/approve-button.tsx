"use client";

import { useState } from "react";

export function ApproveButton({ code, appName }: { code: string; appName: string }) {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  if (state === "done") {
    return <p>You&apos;re signed in to {appName}. You can close this tab and go back to the app.</p>;
  }

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setState("busy");
        setError(null);
        const res = await fetch("/api/auth/ide/approve", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ code }),
        }).catch(() => null);
        if (res?.ok) {
          setState("done");
          return;
        }
        const body = await res?.json().catch(() => null);
        setError(body?.error ?? "Something went wrong. Try again from the app.");
        setState("idle");
      }}
    >
      {error && <p style={{ color: "#e5484d" }}>{error}</p>}
      <button type="submit" disabled={state === "busy"}>
        {state === "busy" ? "Signing in…" : `Continue to ${appName}`}
      </button>
    </form>
  );
}
