"use client";

import { useEffect, useRef } from "react";
import { startPlotter } from "@/components/door/plotter";

// The landing's art: patent-style drawings of what Athion makes and the rack it
// runs on, plotted by a pen one figure at a time. With reduced motion, one finished figure.
export function Drawing() {
  const cv = useRef<HTMLCanvasElement>(null);
  const fx = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!cv.current || !fx.current) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    return startPlotter(cv.current, fx.current, { still });
  }, []);
  return (
    <div className="door-art" aria-hidden="true">
      <canvas ref={cv} />
      <canvas ref={fx} />
    </div>
  );
}
