"use client";

import { useEffect, useRef } from "react";
import { startPlotter } from "@/components/door/plotter";
import { figStatus, type ServiceGlyph } from "@/components/door/figs/status";

// FIG. 1 on the status page: the rack wired to each service, drawn from the live
// checks. It plots once, and again only when a service changes state.
export function StatusFigure({ services }: { services: { glyph: ServiceGlyph; up: boolean }[] }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const fx = useRef<HTMLCanvasElement>(null);
  const key = services.map((s) => `${s.glyph}:${s.up ? 1 : 0}`).join(",");
  useEffect(() => {
    if (!cv.current || !fx.current) return;
    const list = key.split(",").map((k) => { const [glyph, up] = k.split(":"); return { glyph: glyph as ServiceGlyph, up: up === "1" }; });
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const p = startPlotter(cv.current, fx.current, { figs: [() => figStatus(list)], fill: true, loop: false, still, seconds: 5 });
    return () => p.stop();
  }, [key]);
  return (
    <div className="st-fig plot" aria-hidden="true">
      <canvas ref={cv} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
      <canvas ref={fx} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
    </div>
  );
}
