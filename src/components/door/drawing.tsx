"use client";

import { useEffect, useRef } from "react";
import { startPlotter } from "@/components/door/plotter";

// The landing's art: patent-style drawings of what Athion makes and the rack it
// runs on, plotted by a pen one figure at a time. A click or tap on the drawing
// brings the next one. With reduced motion, finished figures only.
export function Drawing() {
  const cv = useRef<HTMLCanvasElement>(null);
  const fx = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = cv.current;
    if (!canvas || !fx.current) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const plotter = startPlotter(canvas, fx.current, { still });
    // The text and links sit above the canvas, so listen on the whole screen and
    // only act on presses that land on the drawing and not on anything interactive.
    const root = (canvas.closest(".door") as HTMLElement | null) ?? document.body;
    const on = (e: MouseEvent) => {
      if ((e.target as Element).closest("a, button, input, label, form, textarea, select")) return false;
      const r = canvas.getBoundingClientRect();
      return plotter.hit(e.clientX - r.left, e.clientY - r.top);
    };
    const click = (e: MouseEvent) => { if (on(e)) plotter.next(); };
    const move = (e: MouseEvent) => { root.style.cursor = on(e) ? "pointer" : ""; };
    root.addEventListener("click", click);
    root.addEventListener("mousemove", move);
    return () => {
      plotter.stop();
      root.removeEventListener("click", click);
      root.removeEventListener("mousemove", move);
      root.style.cursor = "";
    };
  }, []);
  return (
    <div className="door-art" aria-hidden="true">
      <canvas ref={cv} />
      <canvas ref={fx} />
    </div>
  );
}
