"use client";

// A member who joined with a setup code has no password until they choose one. The app they
// joined in holds a credential for that (hex SHA-256 of a token it keeps; Athion keeps only the
// hash of the credential) and opens athion.me with the credential in the address's fragment
// (#first=… on the confirm page, #t=… on /auth/password): browsers never send a fragment to a
// server, so it reaches no log. These read it once, take it out of the address bar, and use it
// (api/auth/password/first).

export type Account = { name: string; email: string; username?: string | null };
export type FirstResult = { ok: true; account: Account } | { ok: false; error: string; reason: string };

const taken = new Map<string, string | null>();

/** The fragment's token for `key`, read once (a second call, as React's dev mode makes, gets the same). */
export function takeFragmentToken(key: "first" | "t"): string | null {
  if (!taken.has(key)) {
    const match = new RegExp(`^#${key}=([0-9a-f]{64})$`).exec(window.location.hash);
    taken.set(key, match?.[1] ?? null);
    if (match) window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }
  return taken.get(key) ?? null;
}

async function post(path: string, body: unknown): Promise<FirstResult> {
  try {
    const res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.account) return { ok: true, account: data.account };
    return { ok: false, error: data?.error ?? "Something went wrong. Try again.", reason: data?.reason ?? "error" };
  } catch {
    return { ok: false, error: "Something went wrong. Try again.", reason: "error" };
  }
}

/** Whose the token is, if it can still choose their password. */
export const checkFirstPassword = (token: string) => post("/api/auth/password/first/check", { token });

/**
 * Chooses the token's member's first password, as its salt, parameters and authKey (the page
 * derived them; the password never leaves it). The browser is then signed in as them.
 */
export const chooseFirstPassword = (token: string, credentials: { salt: string; kdf: unknown; authKey: string }) =>
  post("/api/auth/password/first", { token, ...credentials });
