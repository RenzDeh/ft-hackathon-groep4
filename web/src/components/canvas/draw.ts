"use client";

import { useEffect, useRef, type RefObject } from "react";
import type { Point, Stroke } from "@/lib/types";

/** Width / height of every drawing. Points are 0–1 in both directions, so every screen shows the same shape. */
export const CANVAS_RATIO = 4 / 3;

/** The 8 drawing colors. They are also the drone LED colors: don't add colors a LED can't show. */
export const STROKE_COLORS = [
  { name: "White", hex: "#f4f7fa" },
  { name: "Yellow", hex: "#ffd23f" },
  { name: "Orange", hex: "#ff8a3d" },
  { name: "Red", hex: "#ff5a4e" },
  { name: "Pink", hex: "#ff5fa2" },
  { name: "Violet", hex: "#a78bfa" },
  { name: "Cyan", hex: "#38d4ff" },
  { name: "Lime", hex: "#b8f03a" },
] as const;

export const DEFAULT_COLOR = STROKE_COLORS[0].hex;

export type CanvasSize = { width: number; height: number };

function lineWidth(size: CanvasSize) {
  return Math.max(3, size.width * 0.012);
}

export function clearCanvas(ctx: CanvasRenderingContext2D, size: CanvasSize) {
  ctx.clearRect(0, 0, size.width, size.height);
}

/** Draws a stroke, or only its part from `from` on (to add new points without redrawing everything). */
export function drawStroke(
  ctx: CanvasRenderingContext2D,
  size: CanvasSize,
  color: string,
  points: Point[],
  from = 0,
) {
  if (points.length === 0) return;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth(size);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(points[0].x * size.width, points[0].y * size.height, lineWidth(size) / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  const start = Math.max(0, from - 1);
  ctx.beginPath();
  ctx.moveTo(points[start].x * size.width, points[start].y * size.height);
  for (let i = start + 1; i < points.length; i++) {
    ctx.lineTo(points[i].x * size.width, points[i].y * size.height);
  }
  ctx.stroke();
}

export function paintStrokes(ctx: CanvasRenderingContext2D, size: CanvasSize, strokes: Stroke[]) {
  clearCanvas(ctx, size);
  for (const stroke of strokes) drawStroke(ctx, size, stroke.color, stroke.points);
}

/**
 * Keeps the canvas bitmap as sharp as the screen (device pixel ratio) and calls `onResize`
 * with the CSS size, so the caller can redraw. Returns the latest size in a ref.
 */
export function useCanvasSize(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  onResize: (ctx: CanvasRenderingContext2D, size: CanvasSize) => void,
) {
  const sizeRef = useRef<CanvasSize>({ width: 0, height: 0 });
  const onResizeRef = useRef(onResize);

  useEffect(() => {
    onResizeRef.current = onResize;
  }, [onResize]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sizeRef.current = { width: rect.width, height: rect.height };
      onResizeRef.current(ctx, sizeRef.current);
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [canvasRef]);

  return sizeRef;
}

/** Wrapper classes: the night-sky canvas with a faint dot grid, at a fixed ratio. */
export const canvasFrameClasses =
  "relative aspect-[4/3] w-full overflow-hidden rounded-lg border-3 border-ink bg-canvas shadow-chunky [background-image:radial-gradient(var(--canvas-grid)_1.5px,transparent_1.5px)] [background-size:24px_24px]";
