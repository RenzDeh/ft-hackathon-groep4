"use client";

import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import type { Stroke } from "@/lib/types";
import { canvasFrameClasses, paintStrokes, useCanvasSize, type CanvasSize } from "./draw";

/** Shows strokes as they come in, for guessers and the host screen. `children` lays over the drawing. */
export function ReadOnlyCanvas({
  strokes,
  className,
  label = "The drawing",
  children,
}: {
  strokes: Stroke[];
  className?: string;
  label?: string;
  children?: ReactNode;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef(strokes);

  const redraw = useCallback((ctx: CanvasRenderingContext2D, size: CanvasSize) => {
    paintStrokes(ctx, size, strokesRef.current);
  }, []);
  const sizeRef = useCanvasSize(canvasRef, redraw);

  useEffect(() => {
    strokesRef.current = strokes;
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx && sizeRef.current.width > 0) paintStrokes(ctx, sizeRef.current, strokes);
  }, [strokes, sizeRef]);

  return (
    <div className={cn(canvasFrameClasses, className)}>
      <canvas ref={canvasRef} role="img" aria-label={label} className="absolute inset-0 size-full" />
      {children}
    </div>
  );
}
