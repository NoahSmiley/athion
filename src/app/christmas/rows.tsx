"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { ListItem, ListLink } from "@/lib/christmas";

// This browser's claims: item id -> the token that can undo it. Kept in
// localStorage so a family member can undo their own mark later on the same phone.
const TOKENS = "xm-claims";
const NAME = "xm-name";

function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

// "$449 at Amazon", "Case only, $124.95 at Amazon", "Used on Reverb", "More on eBay".
function place(l: ListLink): string {
  if (l.kind === "search") return l.label ?? `More on ${l.store}`;
  const at = `${l.store === "eBay" ? "on" : "at"} ${l.store}`;
  if (l.price) return [l.label, `${l.price} ${at}`].filter(Boolean).join(", ");
  if (!l.label) return l.store;
  return l.label.includes(l.store) ? l.label : `${l.label} ${at}`;
}

export function ListRows({ items, owner }: { items: ListItem[]; owner: boolean }) {
  const router = useRouter();
  const [mine, setMine] = useState<Record<string, string>>({});
  const [name, setName] = useState("");
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; text: string } | null>(null);

  useEffect(() => {
    setMine(load(TOKENS, {}));
    setName(load(NAME, ""));
  }, []);

  if (items.length === 0) return <p className="xm-empty">Nothing on the list yet.</p>;

  async function claim(id: string) {
    setBusy(id);
    setError(null);
    const by = name.trim();
    save(NAME, by);
    const res = await fetch(`/api/christmas/${id}/claim`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ by }) }).catch(() => null);
    const body = await res?.json().catch(() => null);
    if (res?.ok && body?.token) {
      const next = { ...mine, [id]: body.token as string };
      setMine(next);
      save(TOKENS, next);
      setAsking(null);
    } else {
      setError({ id, text: body?.error ?? "That didn't go through. Try again." });
    }
    setBusy(null);
    router.refresh();
  }

  async function undo(id: string) {
    setBusy(id);
    setError(null);
    const res = await fetch(`/api/christmas/${id}/claim`, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: mine[id] }) }).catch(() => null);
    if (res?.ok || res?.status === 403) {
      const next = { ...mine };
      delete next[id];
      setMine(next);
      save(TOKENS, next);
    }
    if (!res?.ok) setError({ id, text: "That didn't go through. Try again." });
    setBusy(null);
    router.refresh();
  }

  const open = items.filter((i) => !i.claim);
  const taken = items.filter((i) => i.claim);

  const row = (item: ListItem) => {
    const yours = item.claim && mine[item.id];
    const [first, ...rest] = item.links;
    return (
      <li key={item.id} className={item.claim ? "xm-row xm-taken" : "xm-row"}>
        <div className="xm-what">
          {item.wanted && <span className="xm-tag">Most wanted</span>}
          {first ? (
            <a href={first.url} target="_blank" rel="noopener noreferrer" className="xm-title">
              {item.title}
              <span className="xm-arrow" aria-hidden="true">↗</span>
            </a>
          ) : (
            <span className="xm-title">{item.title}</span>
          )}
          {first && <span className="xm-meta">{place(first)}</span>}
          {rest.length > 0 && (
            <span className="xm-also">
              Also at{" "}
              {rest.map((l, i) => (
                <span key={l.url}>
                  {i > 0 && <span className="st-dim">{"  ·  "}</span>}
                  <a href={l.url} target="_blank" rel="noopener noreferrer">
                    {place(l)}
                  </a>
                </span>
              ))}
            </span>
          )}
          {item.note && <span className="xm-note">{item.note}</span>}
          {error?.id === item.id && <span className="xm-error">{error.text}</span>}
        </div>

        {!owner && (
          <div className="xm-act">
            {yours ? (
              <>
                <span>You&apos;re getting this</span>
                <button type="button" className="xm-link" disabled={busy === item.id} onClick={() => undo(item.id)}>
                  Undo
                </button>
              </>
            ) : item.claim ? (
              <span className="st-dim">{item.claim.by ? `${item.claim.by} has it` : "Someone has it"}</span>
            ) : asking === item.id ? (
              <form
                className="xm-ask"
                onSubmit={(e) => {
                  e.preventDefault();
                  claim(item.id);
                }}
              >
                <input
                  className="xm-input"
                  placeholder="Your name (optional)"
                  value={name}
                  maxLength={40}
                  autoFocus
                  onChange={(e) => setName(e.target.value)}
                />
                <button type="submit" className="xm-link" disabled={busy === item.id}>
                  Mark it
                </button>
                <button type="button" className="xm-link st-dim" onClick={() => setAsking(null)}>
                  Cancel
                </button>
              </form>
            ) : (
              <button type="button" className="xm-link" onClick={() => setAsking(item.id)}>
                I&apos;m getting this
              </button>
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <>
      <ul className="xm-rows">{open.map(row)}</ul>
      {taken.length > 0 && (
        <>
          <h2 className="xm-sub">Already taken</h2>
          <ul className="xm-rows">{taken.map(row)}</ul>
        </>
      )}
    </>
  );
}
