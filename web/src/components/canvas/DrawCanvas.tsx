"use client";

import { useCallback, useEffect, useImperativeHandle, useRef, type PointerEvent, type Ref } from "react";
import { cn } from "@/components/ui/cn";
import { randomId } from "@/lib/game";
import { totalLength } from "@/lib/resample";
import type { Point, Stroke } from "@/lib/types";
import { canvasFrameClasses, drawStroke, paintStrokes, useCanvasSize } from "./draw";

/** A piece of a stroke, ready to send as a `stroke` message. */
export type StrokeChunk = { strokeId: string; color: string; points: Point[]; done: boolean };

export type DrawCanvasHandle = {
  /** Removes the last finished stroke and returns its id, or null when there is nothing to undo. */
  undo: () => string | null;
  clear: () => void;
};

/** At most ±10 messages per second. */
const FLUSH_MS = 100;
/** `strokeMessageSchema` allows at most 200 points per message. */
const MAX_POINTS = 200;
/** Only keep a point when the finger moved at least this many CSS pixels. */
const MIN_MOVE_PX = 3;

type Active = { pointerId: number; stroke: Stroke; pending: Point[]; lastX: number; lastY: number };

function round(value: number) {
  return Math.round(Math.min(1, Math.max(0, value)) * 10000) / 10000;
}

/**
 * The drawer's canvas. Draws straight onto the <canvas> (no React state per point) and hands out
 * strokes in batches through `onStroke`. Ink is line length in canvas units (see lib/resample.ts):
 * drawing stops at `maxInk`, and `onInkChange` reports the length used at most ±10 times per second.
 */
export function DrawCanvas({
  color,
  onStroke,
  maxInk = Infinity,
  onInkChange,
  disabled = false,
  className,
  label = "Drawing canvas",
  initialStrokes,
  singleStroke = false,
  onReplace,
  ref,
}: {
  color: string;
  onStroke: (chunk: StrokeChunk) => void;
  /** Strokes already drawn this turn (the drawer's phone was reloaded); only read when the canvas mounts. */
  initialStrokes?: Stroke[];
  /** One continuous path: a new stroke replaces the old one (reported through `onReplace`). */
  singleStroke?: boolean;
  onReplace?: (strokeIds: string[]) => void;
  maxInk?: number;
  onInkChange?: (used: number) => void;
  disabled?: boolean;
  className?: string;
  label?: string;
  ref?: Ref<DrawCanvasHandle>;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<Stroke[]>(initialStrokes ?? []);
  const activeRef = useRef<Active | null>(null);
  const usedRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const colorRef = useRef(color);
  const onStrokeRef = useRef(onStroke);
  const onInkRef = useRef(onInkChange);
  const maxInkRef = useRef(maxInk);
  const onReplaceRef = useRef(onReplace);

  useEffect(() => {
    colorRef.current = color;
    onStrokeRef.current = onStroke;
    onInkRef.current = onInkChange;
    maxInkRef.current = maxInk;
    onReplaceRef.current = onReplace;
  }, [color, onStroke, onInkChange, maxInk, onReplace]);

  const redraw = useCallback((ctx: CanvasRenderingContext2D, size: { width: number; height: number }) => {
    paintStrokes(ctx, size, strokesRef.current);
  }, []);
  const sizeRef = useCanvasSize(canvasRef, redraw);

  const repaint = useCallback(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) paintStrokes(ctx, sizeRef.current, strokesRef.current);
    usedRef.current = totalLength(strokesRef.current);
    onInkRef.current?.(usedRef.current);
  }, [sizeRef]);

  const flush = useCallback((done: boolean) => {
    const active = activeRef.current;
    if (!active) return;
    onInkRef.current?.(usedRef.current);
    if (active.pending.length === 0 && !done) return;
    const points = active.pending.length > 0 ? active.pending : active.stroke.points.slice(-1);
    active.pending = [];
    onStrokeRef.current({ strokeId: active.stroke.id, color: active.stroke.color, points, done });
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  }, []);

  useEffect(() => stopTimer, [stopTimer]);

  // Restored strokes count as ink already used.
  useEffect(() => {
    if (strokesRef.current.length === 0) return;
    usedRef.current = totalLength(strokesRef.current);
    onInkRef.current?.(usedRef.current);
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      undo() {
        if (activeRef.current) return null;
        const removed = strokesRef.current.pop();
        if (!removed) return null;
        repaint();
        return removed.id;
      },
      clear() {
        if (activeRef.current) return;
        strokesRef.current = [];
        repaint();
      },
    }),
    [repaint],
  );

  function toPoint(event: { clientX: number; clientY: number }, rect: DOMRect): Point {
    return { x: round((event.clientX - rect.left) / rect.width), y: round((event.clientY - rect.top) / rect.height) };
  }

  function addPoint(active: Active, event: { clientX: number; clientY: number }, rect: DOMRect) {
    const dx = event.clientX - active.lastX;
    const dy = event.clientY - active.lastY;
    if (dx * dx + dy * dy < MIN_MOVE_PX * MIN_MOVE_PX) return;
    const point = toPoint(event, rect);
    const previous = active.stroke.points[active.stroke.points.length - 1];
    const length = Math.hypot(point.x - previous.x, point.y - previous.y);
    if (usedRef.current + length > maxInkRef.current) return;
    usedRef.current += length;
    active.lastX = event.clientX;
    active.lastY = event.clientY;
    active.stroke.points.push(point);
    active.pending.push(point);
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) drawStroke(ctx, sizeRef.current, active.stroke.color, active.stroke.points, active.stroke.points.length - 1);
    if (active.pending.length >= MAX_POINTS) flush(false);
  }

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (disabled || activeRef.current || !event.isPrimary) return;
    if (singleStroke && strokesRef.current.length > 0) {
      const removed = strokesRef.current.map((stroke) => stroke.id);
      strokesRef.current = [];
      repaint();
      onReplaceRef.current?.(removed);
    }
    if (usedRef.current >= maxInkRef.current) return;
    event.preventDefault();
    const canvas = event.currentTarget;
    canvas.setPointerCapture(event.pointerId);
    const rect = canvas.getBoundingClientRect();
    const first = toPoint(event, rect);
    const stroke: Stroke = { id: randomId(), color: colorRef.current, points: [first] };
    strokesRef.current.push(stroke);
    activeRef.current = { pointerId: event.pointerId, stroke, pending: [first], lastX: event.clientX, lastY: event.clientY };
    const ctx = canvas.getContext("2d");
    if (ctx) drawStroke(ctx, sizeRef.current, stroke.color, stroke.points);
    stopTimer();
    timerRef.current = setInterval(() => flush(false), FLUSH_MS);
  }

  function onPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const active = activeRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const events = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const e of events.length > 0 ? events : [event.nativeEvent]) addPoint(active, e, rect);
  }

  function onPointerEnd(event: PointerEvent<HTMLCanvasElement>) {
    const active = activeRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    addPoint(active, event, event.currentTarget.getBoundingClientRect());
    stopTimer();
    flush(true);
    activeRef.current = null;
  }

  return (
    <div className={cn(canvasFrameClasses, className)}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onContextMenu={(event) => event.preventDefault()}
        className={cn("absolute inset-0 size-full touch-none select-none", disabled ? "cursor-not-allowed" : "cursor-crosshair")}
      />
    </div>
  );
}
