// The Athion mark: one line that rises steeply over a round top, falls away and
// runs on as a level line, like a plucked string. The left leg ends flat on the
// bottom of the line; that end is drawn as a small filled wedge rather than
// clipped, because Safari clips a stroked path to its geometry and would flatten
// the top. Drawn in currentColor on a 56 x 35 grid (scripts/art/mark).
export function AthionMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="-1 -0.5 57 36"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      {title && <title>{title}</title>}
      <path
        d="M1.07,34.86 L4.8,6.47 A5.6,5.6 0 0 1 15.07,4.19 L32.5,31.54 Q34,33.9 36.8,33.9 L55.4,33.9"
        stroke="currentColor"
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      <path d="M0.03,34.37 L-0.05,35 L2.17,35 L2.21,34.65Z" fill="currentColor" />
    </svg>
  );
}
