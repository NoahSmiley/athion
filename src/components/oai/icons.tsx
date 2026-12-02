// Icons exactly as openai.com inlines them, plus their sprite-sheet icons
// (served locally from /icons/cms/e1ccee80f3f2a14c/).

export function Chevron() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={10} fill="none" viewBox="2.641 -1.25 11.563 18.5" style={{ aspectRatio: "10 / 16" }} aria-hidden="true" className="scale-inline-100">
      <path fill="currentColor" d="M5.47 12.47a.75.75 0 1 0 1.06 1.06l4.765-4.764a1.083 1.083 0 0 0 0-1.532L6.53 2.47a.75.75 0 1 0-1.06 1.06L9.94 8z" style={{ fillOpacity: "1" }} />
    </svg>
  );
}

export function ArrowOut({ width = 11 }: { width?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={width} fill="none" viewBox="1.243 0.843 9.483 10.345" style={{ aspectRatio: "11 / 12" }} aria-hidden="true" className="scale-inline-100">
      <path fill="currentColor" d="M8.949 2.505a.497.497 0 0 1 .546.546L9.5 3.1V8a.5.5 0 0 1-1 0V4.207l-5.147 5.15a.5.5 0 1 1-.707-.707L7.794 3.5H4a.5.5 0 0 1 0-1h4.9z" style={{ fillOpacity: "1" }} />
    </svg>
  );
}

export function SendArrow() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={24} height={24} fill="none" viewBox="0 0 24 24" className="size-3/4">
      <path fill="currentColor" d="M10.94 5.646a1.5 1.5 0 0 1 2.12 0l4.647 4.647a1 1 0 0 1-1.414 1.414L13 8.414V18a1 1 0 0 1-2 0V8.414l-3.293 3.293a1 1 0 0 1-1.414-1.414z" style={{ fillOpacity: "1" }} />
    </svg>
  );
}

export function DownChevron() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={10} fill="none" viewBox="2.219 -0.578 11.563 18.5" style={{ aspectRatio: "10 / 16" }} className="size-4">
      <path fill="currentColor" d="M12.47 5.72a.75.75 0 1 1 1.06 1.06l-4.764 4.765a1.083 1.083 0 0 1-1.532 0L2.47 6.78a.75.75 0 1 1 1.06-1.06L8 10.19z" style={{ fillOpacity: "1" }} />
    </svg>
  );
}

export function Sprite({ name, size, box }: { name: string; size: number; box?: number }) {
  const b = box ?? size;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${b} ${b}`}>
      <use href={`/icons/cms/e1ccee80f3f2a14c/${name}.svg#size-${b}`} width={b} height={b} />
    </svg>
  );
}
