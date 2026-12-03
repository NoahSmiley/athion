"use client";

import { useEffect, useRef } from "react";
import { startPlotter, type Plotter } from "@/components/door/plotter";
import { startField, type FieldKind } from "@/components/plot/fields";
import { FIGURES, type FigId } from "@/components/plot/registry";

// Inline so a canvas can never show at its raw pixel size, whatever the CSS does.
const fillStyle = { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" } as const;

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// A patent figure drawn by the pen when it scrolls into view. Once drawn it stays;
// a click draws it again. With loop, the figures cycle like the landing's and a
// click brings the next. Bare drops dimensions and numerals for small tiles.
export function Plot({
  ids,
  numbers,
  loop = false,
  bare = false,
  label,
  pad,
  seconds,
  fill = false,
  className = "",
}: {
  ids: FigId[];
  numbers?: number[];
  loop?: boolean;
  bare?: boolean;
  label?: boolean;
  pad?: number;
  seconds?: number;
  fill?: boolean; // fill a positioned parent instead of sizing itself
  className?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const fx = useRef<HTMLCanvasElement>(null);
  const plotter = useRef<Plotter | null>(null);
  const key = ids.join(",");
  useEffect(() => {
    if (!host.current || !cv.current || !fx.current) return;
    const figs = key.split(",").map((id) => FIGURES[id as FigId]);
    const p = startPlotter(cv.current, fx.current, { figs, numbers, loop, bare, label, pad, seconds, fill: true, play: false, still: reduced() });
    plotter.current = p;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { p.start(); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(host.current);
    return () => { io.disconnect(); p.stop(); };
    // numbers is static per page; the figure list is the identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, loop, bare, label, pad, seconds]);
  return (
    <div ref={host} className={`plot ${className}`} style={fill ? { position: "absolute", inset: 0 } : undefined} aria-hidden="true" onClick={() => (loop ? plotter.current?.next() : plotter.current?.replay())}>
      <canvas ref={cv} style={fillStyle} />
      <canvas ref={fx} style={fillStyle} />
    </div>
  );
}

// A moving line field behind a hero or closing band; runs only while on screen.
export function Field({ kind, focus, className = "" }: { kind: FieldKind; focus?: [number, number, number]; className?: string }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const fx = useRef<HTMLCanvasElement>(null);
  const f = focus?.join(",");
  useEffect(() => {
    if (!cv.current || !fx.current) return;
    const field = startField(cv.current, fx.current, kind, { still: reduced(), focus: f ? (f.split(",").map(Number) as [number, number, number]) : undefined });
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? field.resume() : field.pause()));
    io.observe(cv.current.parentElement!);
    return () => { io.disconnect(); field.stop(); };
  }, [kind, f]);
  return (
    <div className={`plot-field ${className}`} aria-hidden="true">
      <canvas ref={cv} style={fillStyle} />
      <canvas ref={fx} style={fillStyle} />
    </div>
  );
}
