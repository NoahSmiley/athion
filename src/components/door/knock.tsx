"use client";

// "I have an invitation" lower on the landing page: takes the visitor back up
// to the door with the code field open.
export function Knock({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <button type="button" className={className} onClick={() => window.dispatchEvent(new Event("athion:knock"))}>
      {children}
    </button>
  );
}
