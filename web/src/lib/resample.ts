import type { Point, Stroke } from "./types";

/** A resampled point: where one drone goes on the canvas (0..1), with the color of its stroke. */
export type ResampledPoint = Point & { color: string };

/**
 * Meters per canvas unit. Temporary default until `canvasScale()` from `swarm.ts` exists (issue #17):
 * room 6 x 3 m with 0.3 m margin gives a usable 5.4 x 2.4 m, and the same scale for x and y means
 * the smallest side wins: 1 canvas unit = 2.4 m.
 */
export const DEFAULT_METERS_PER_UNIT = 2.4;

/** Strictest minimum distance between drones (vertical), so every drone needs at least this much line. */
export const MIN_INK_PER_DRONE_M = 0.5;

function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Length of one stroke in canvas units (sum of the distances between consecutive points). */
export function strokeLength(stroke: Stroke): number {
  let length = 0;
  for (let i = 1; i < stroke.points.length; i++) {
    length += distance(stroke.points[i - 1], stroke.points[i]);
  }
  return length;
}

/** Length of all strokes together in canvas units. */
export function totalLength(strokes: Stroke[]): number {
  return strokes.reduce((sum, stroke) => sum + strokeLength(stroke), 0);
}

/**
 * Returns exactly `n` points, spread evenly over the total length of all strokes.
 * Points sit at the middle of each equal slice ((i + 0.5) × spacing), so the ends of a line get the
 * same room as the rest. There is no connection between the end of one stroke and the start of the next.
 * Dots (strokes without length) only get points when nothing else has length.
 */
export function resample(strokes: Stroke[], n: number): ResampledPoint[] {
  const count = Math.max(0, Math.floor(n));
  const drawn = strokes.filter((stroke) => stroke.points.length > 0);
  if (count === 0 || drawn.length === 0) return [];

  const total = totalLength(drawn);
  if (total === 0) {
    // Only dots: share the drones over the dots, round robin.
    return Array.from({ length: count }, (_, i) => {
      const stroke = drawn[i % drawn.length];
      return { ...stroke.points[0], color: stroke.color };
    });
  }

  const spacing = total / count;
  const result: ResampledPoint[] = [];
  let target = spacing / 2;
  let walked = 0;

  for (const stroke of drawn) {
    for (let i = 1; i < stroke.points.length && result.length < count; i++) {
      const a = stroke.points[i - 1];
      const b = stroke.points[i];
      const segment = distance(a, b);
      if (segment === 0) continue;

      while (target <= walked + segment && result.length < count) {
        const t = (target - walked) / segment;
        result.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, color: stroke.color });
        target += spacing;
      }
      walked += segment;
    }
  }

  // Floating point safety net: fill up with the last drawn point.
  const last = drawn[drawn.length - 1];
  while (result.length < count) {
    result.push({ ...last.points[last.points.length - 1], color: last.color });
  }
  return result;
}

/** Maximum total line length (canvas units) the drones can show: every drone needs at least 0.5 m of line. */
export function maxInkLength(droneCount: number, metersPerUnit = DEFAULT_METERS_PER_UNIT): number {
  if (droneCount <= 0 || metersPerUnit <= 0) return 0;
  return (droneCount * MIN_INK_PER_DRONE_M) / metersPerUnit;
}

/** Ink left for the ink bar, from 1 (nothing drawn) to 0 (full). */
export function remainingInk(
  strokes: Stroke[],
  droneCount: number,
  metersPerUnit = DEFAULT_METERS_PER_UNIT,
): number {
  const max = maxInkLength(droneCount, metersPerUnit);
  if (max === 0) return 0;
  return Math.min(1, Math.max(0, 1 - totalLength(strokes) / max));
}
