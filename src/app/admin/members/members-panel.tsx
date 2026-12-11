"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { RoleSelect } from "./role-select";

export type Row = {
  id: string;
  email: string;
  name: string | null;
  role: string;
  createdAt: string;
  isSelf: boolean;
  code: { state: "open" | "used" | "expired"; at: string; via: string | null } | null;
};

export type Event = {
  id: number;
  kind: string;
  detail: string | null;
  createdAt: string;
  member: string | null;
  actor: string | null;
};

/** A code just made, shown once: whose, its digits, until when. */
type Shown = { name: string; digits: string; expiresAt: string; jellyfin?: "ready" | "later" };

// Dates are written in the viewer's time zone, so only once the page is in the browser.
function useMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const longDay = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "long", day: "numeric" });
const moment = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

async function send(url: string, method: string, body?: unknown) {
  const r = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error ?? "Something went wrong. Try again."), { field: data.field as string | undefined });
  return data;
}

function AddMember({ onAdded }: { onAdded: (shown: Shown) => void }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [username, setUsername] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  // The username follows the name until it is edited: "RayRayD" makes "rayrayd".
  const shownUsername = username ?? name.toLowerCase().replace(/[^a-z0-9_-]+/g, "").slice(0, 32);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const data = await send("/api/admin/members", "POST", { name, username: shownUsername, email });
      onAdded({ name: data.member.name, digits: data.code.digits, expiresAt: data.code.expiresAt, jellyfin: data.jellyfin });
      setName("");
      setUsername(null);
      setEmail("");
      router.refresh();
    } catch (err) {
      setError({ message: (err as Error).message, field: (err as { field?: string }).field });
    } finally {
      setBusy(false);
    }
  };

  const invalid = (field: string) => (error?.field === field ? true : undefined);
  return (
    <form className="add-member" onSubmit={submit}>
      <h2>Add a member</h2>
      <div className="add-member-fields">
        <label>
          <span className="muted">Name</span>
          <input required maxLength={64} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={invalid("name")} autoComplete="off" />
        </label>
        <label>
          <span className="muted">Username</span>
          <input
            required
            maxLength={32}
            value={shownUsername}
            onChange={(e) => setUsername(e.target.value.toLowerCase())}
            aria-invalid={invalid("username")}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
          />
        </label>
        <label>
          <span className="muted">Email</span>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={invalid("email")} autoComplete="off" />
        </label>
        <button type="submit" disabled={busy}>{busy ? "Adding…" : "Add member"}</button>
      </div>
      {error && <p role="alert" className="admin-error">{error.message}</p>}
    </form>
  );
}

function CodePanel({ shown, onDone }: { shown: Shown; onDone: () => void }) {
  const mounted = useMounted();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shown.digits);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // The digits are on screen to copy by hand.
    }
  };
  return (
    <section className="setup-code" aria-live="polite" aria-label={`${shown.name}'s code`}>
      <p className="setup-code-who">{shown.name}&apos;s code</p>
      <p className="setup-code-digits">{shown.digits}</p>
      <p className="muted setup-code-note">
        Works once, in Flux or at athion.me, until {mounted ? longDay(shown.expiresAt) : "…"}. Copy it now: it isn&apos;t shown again.
        {shown.jellyfin === "later" && " Prime sets up their library the first time they use it."}
      </p>
      <div className="setup-code-actions">
        <button type="button" onClick={copy}>{copied ? "Copied" : "Copy"}</button>
        <button type="button" className="admin-link" onClick={onDone}>Done</button>
      </div>
    </section>
  );
}

function CodeCell({ row, onCode }: { row: Row; onCode: (shown: Shown) => void }) {
  const router = useRouter();
  const mounted = useMounted();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = row.name ?? row.email;
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const make = () =>
    run(async () => {
      const data = await send(`/api/admin/members/${row.id}/code`, "POST");
      onCode({ name: data.name, digits: data.code.digits, expiresAt: data.code.expiresAt });
    });
  const revoke = () => {
    if (!window.confirm(`Revoke ${name}'s code? It stops working.`)) return;
    void run(async () => {
      await send(`/api/admin/members/${row.id}/code`, "DELETE");
    });
  };

  const c = row.code;
  const state = !c || !mounted
    ? null
    : c.state === "open"
      ? `Until ${day(c.at)}`
      : c.state === "used"
        ? `Used ${c.via === "flux" ? "in Flux" : "at athion.me"} ${day(c.at)}`
        : `Expired ${day(c.at)}`;
  if (row.isSelf) return null;
  return (
    <div className="code-cell">
      {state && <span className="muted">{state}</span>}
      <span className="code-cell-actions">
        <button type="button" className="admin-link" onClick={make} disabled={busy}>New code</button>
        {c?.state === "open" && (
          <button type="button" className="admin-link" onClick={revoke} disabled={busy}>Revoke</button>
        )}
      </span>
      {error && <span className="admin-error">{error}</span>}
    </div>
  );
}

function sentence(e: Event): string {
  const member = e.member ?? "a removed account";
  const actor = e.actor ?? "Someone";
  switch (e.kind) {
    case "added":
      return `${actor} added ${member}`;
    case "code":
      return `${actor} made a code for ${member}, until ${e.detail ? longDay(e.detail) : "a week from then"}`;
    case "revoked":
      return `${actor} revoked ${member}'s code`;
    case "used":
      return `${member} used their code ${e.detail === "flux" ? "in Flux" : "at athion.me"}`;
    case "password":
      return `${member} chose a password ${e.detail === "flux" ? "from Flux" : "at athion.me"}`;
    case "upgraded":
      return `${member} moved to the new sign-in, same password, ${e.detail === "flux" ? "in Flux" : "at athion.me"}`;
    default:
      return `${member}: ${e.kind}`;
  }
}

export function MembersPanel({ rows, events }: { rows: Row[]; events: Event[] }) {
  const mounted = useMounted();
  const [shown, setShown] = useState<Shown | null>(null);

  return (
    <>
      <AddMember onAdded={setShown} />
      {shown && <CodePanel key={shown.digits} shown={shown} onDone={() => setShown(null)} />}

      <table className="admin-apps-table">
        <thead>
          <tr>
            <th>Member</th>
            <th>Role</th>
            <th>Setup code</th>
            <th className="hide-mobile">Joined</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>
                {row.name ?? "—"}
                <div className="muted email-cell admin-sub">{row.email}</div>
              </td>
              <td><RoleSelect userId={row.id} role={row.role} isSelf={row.isSelf} /></td>
              <td><CodeCell row={row} onCode={setShown} /></td>
              <td className="muted hide-mobile">{mounted ? day(row.createdAt) : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Activity</h2>
      {events.length === 0 ? (
        <p className="muted">Nothing yet.</p>
      ) : (
        <ol className="admin-activity">
          {events.map((e) => (
            <li key={e.id}>
              <span className="muted admin-activity-when">{mounted ? moment(e.createdAt) : ""}</span>
              <span>{mounted ? sentence(e) : ""}</span>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
