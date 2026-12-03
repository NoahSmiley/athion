"use client";

// A locked tile on the landing page: clicking it sends the visitor back up to
// the door with a note saying what they tried to open.
export function Knock({ name, className, children }: { name: string; className?: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => window.dispatchEvent(new CustomEvent("athion:knock", { detail: name }))}
    >
      {children}
    </button>
  );
}
