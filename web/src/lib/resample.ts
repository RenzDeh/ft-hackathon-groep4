import { canvasScale, ROOM } from "./swarm";
import type { Point, Stroke } from "./types";

// One point per drone, still on the canvas (0..1). canvasToRoom in swarm.ts turns it into meters.
export type ResampledPoint = Point & { color: string };

// Every drone needs at least this much line (meters), otherwise they fly too close together.
export const MIN_INK_PER_DRONE_M = Math.max(ROOM.minDistH, ROOM.minDistV);

function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function strokeLength(stroke: Stroke): number {
  let length = 0;
  for (let i = 1; i < stroke.points.length; i++) {
    length += distance(stroke.points[i - 1], stroke.points[i]);
  }
  return length;
}

export function totalLength(strokes: Stroke[]): number {
  return strokes.reduce((sum, stroke) => sum + strokeLength(stroke), 0);
}

// The drawing has hundreds of uneven points; this returns exactly n, evenly spread over all strokes.
export function resample(strokes: Stroke[], n: number): ResampledPoint[] {
  const count = Math.max(0, Math.floor(n));
  const drawn = strokes.filter((stroke) => stroke.points.length > 0);
  if (count === 0 || drawn.length === 0) return [];

  const total = totalLength(drawn);
  if (total === 0) {
    // Only dots: share the drones over the dots.
    return Array.from({ length: count }, (_, i) => {
      const stroke = drawn[i % drawn.length];
      return { ...stroke.points[0], color: stroke.color };
    });
  }

  // Walk along the strokes and drop a point every `spacing`. Starting at half a spacing
  // gives both ends of a line the same room. Between strokes we jump, no connecting line.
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
        // The point falls between two drawn points: interpolate.
        const t = (target - walked) / segment;
        result.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, color: stroke.color });
        target += spacing;
      }
      walked += segment;
    }
  }

  // Rounding can leave us one short: fill up with the last point.
  const last = drawn[drawn.length - 1];
  while (result.length < count) {
    result.push({ ...last.points[last.points.length - 1], color: last.color });
  }
  return result;
}

// How much line (canvas units) the drones can show. canvasScale converts meters to canvas units.
export function maxInkLength(droneCount: number, metersPerUnit = canvasScale()): number {
  if (droneCount <= 0 || metersPerUnit <= 0) return 0;
  return (droneCount * MIN_INK_PER_DRONE_M) / metersPerUnit;
}

// For the ink bar on the drawing screen: 1 = nothing drawn, 0 = full.
export function remainingInk(
  strokes: Stroke[],
  droneCount: number,
  metersPerUnit = canvasScale(),
): number {
  const max = maxInkLength(droneCount, metersPerUnit);
  if (max === 0) return 0;
  return Math.min(1, Math.max(0, 1 - totalLength(strokes) / max));
}
