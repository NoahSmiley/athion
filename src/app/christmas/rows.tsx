import type { ListItem, ListLink } from "@/lib/christmas";

// "$449 at Amazon", "Case only, $124.95 at Amazon", "Used on Reverb", "More on eBay".
function place(l: ListLink): string {
  if (l.kind === "search") return l.label ?? `More on ${l.store}`;
  const at = `${l.store === "eBay" ? "on" : "at"} ${l.store}`;
  if (l.price) return [l.label, `${l.price} ${at}`].filter(Boolean).join(", ");
  if (!l.label) return l.store;
  return l.label.includes(l.store) ? l.label : `${l.label} ${at}`;
}

// Each item: its name linking to the best place to buy it, that place and price, any
// other places, and a note.
export function ListRows({ items }: { items: ListItem[] }) {
  if (items.length === 0) return <p className="xm-empty">Nothing on the list yet.</p>;
  return (
    <ul className="xm-rows">
      {items.map((item) => {
        const [first, ...rest] = item.links;
        return (
          <li key={item.id} className="xm-row">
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
            </div>
          </li>
        );
      })}
    </ul>
  );
}
