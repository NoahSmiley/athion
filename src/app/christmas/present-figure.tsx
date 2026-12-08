"use client";

import { useEffect, useRef } from "react";
import { startPlotter } from "@/components/door/plotter";
import { figPresent } from "@/components/door/figs/christmas";

// FIG. 1 on the Christmas list: a wrapped present, plotted once; a tap draws it again.
export function PresentFigure() {
  const cv = useRef<HTMLCanvasElement>(null);
  const fx = useRef<HTMLCanvasElement>(null);
  const replay = useRef<() => void>(() => {});
  useEffect(() => {
    if (!cv.current || !fx.current) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const p = startPlotter(cv.current, fx.current, { figs: [figPresent], fill: true, loop: false, still, seconds: 6 });
    replay.current = () => p.replay();
    return () => p.stop();
  }, []);
  return (
    <div className="xm-fig plot" aria-hidden="true" onClick={() => replay.current()}>
      <canvas ref={cv} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
      <canvas ref={fx} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
    </div>
  );
}
