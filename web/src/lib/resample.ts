import { canvasScale, minSpacing } from "./swarm";
import type { Point, Stroke } from "./types";

// One point per drone, still on the canvas (0..1). canvasToRoom in swarm.ts turns it into meters.
// corner: a sharp turn or the end of a line; these come first, so they win when points are too close.
export type ResampledPoint = Point & { color: string; corner?: boolean };

const WOBBLE = 0.01; // canvas units (5 cm on a 5 m board): smaller bumps are a shaky finger, not the shape
const CORNER_ANGLE = Math.PI / 4; // the line turns more than 45°: a corner that gets its own drone
const CLOSED = 0.03; // start and end this close: a closed shape (circle, star), one drone on the seam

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

// Straightens a shaky line (Ramer-Douglas-Peucker): keeps only the points that change the shape.
export function simplify(points: Point[], tolerance = WOBBLE): Point[] {
  if (points.length < 3) return points;
  const first = points[0];
  const last = points[points.length - 1];
  const length = distance(first, last);
  let farthest = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const off =
      length === 0
        ? distance(first, p)
        : Math.abs((last.x - first.x) * (first.y - p.y) - (first.x - p.x) * (last.y - first.y)) / length;
    if (off > farthest) {
      farthest = off;
      index = i;
    }
  }
  if (farthest <= tolerance) return [first, last];
  return [...simplify(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(points.slice(index), tolerance)];
}

// How sharply the line turns at b: 0 = straight on, π = straight back.
function turn(a: Point, b: Point, c: Point): number {
  const angle = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x);
  return Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
}

type Anchor = { point: Point; color: string; sharpness: number };
type Piece = { points: Point[]; color: string; length: number; inside: number };

// Splits every stroke at its corners: the corners become anchors, the bits between them pieces.
function cut(strokes: Stroke[]) {
  const anchors: Anchor[] = [];
  const pieces: Piece[] = [];
  for (const stroke of strokes) {
    const line = simplify(stroke.points);
    const { color } = stroke;
    if (line.length === 1 || strokeLength({ ...stroke, points: line }) === 0) {
      anchors.push({ point: line[0], color, sharpness: Math.PI }); // a dot
      continue;
    }
    const closed = line.length > 3 && distance(line[0], line[line.length - 1]) < CLOSED;
    let start = 0;
    // An open line always starts with an anchor; a closed one only if the seam is a corner.
    const seam = closed ? turn(line[line.length - 2], line[0], line[1]) : Math.PI;
    if (!closed || seam > CORNER_ANGLE) anchors.push({ point: line[0], color, sharpness: seam });
    for (let i = 1; i < line.length; i++) {
      const end = i === line.length - 1;
      const sharpness = end ? Math.PI : turn(line[i - 1], line[i], line[i + 1]);
      if (!end && sharpness <= CORNER_ANGLE) continue;
      const points = line.slice(start, i + 1);
      pieces.push({ points, color, length: strokeLength({ ...stroke, points }), inside: 0 });
      // The end of a closed shape is its start again: no second drone there.
      if (!(end && closed)) anchors.push({ point: line[i], color, sharpness });
      start = i;
    }
  }
  return { anchors, pieces };
}

// The point at `along` canvas units from the start of a piece.
function pointAt(points: Point[], along: number): Point {
  let walked = 0;
  for (let i = 1; i < points.length; i++) {
    const segment = distance(points[i - 1], points[i]);
    if (segment > 0 && walked + segment >= along) {
      const t = (along - walked) / segment;
      const [a, b] = [points[i - 1], points[i]];
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    walked += segment;
  }
  return points[points.length - 1];
}

const FILL = 0.9; // a scaled-up drawing fills 90% of the board, so the drones keep away from its edge

// Every drone needs minSpacing of line, so a small drawing (a flag in a corner) only gets a few drones.
// Scaled up until it fills the board, it gets as many as the swarm has. Same scale for x and y, so the
// shape stays the same; a drawing that already fills the board stays as it is.
export function fitToBoard(strokes: Stroke[], fill = FILL): Stroke[] {
  const points = strokes.flatMap((stroke) => stroke.points);
  if (points.length === 0) return strokes;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const size = Math.max(maxX - minX, maxY - minY);
  if (size < 1e-3) return strokes; // only a dot: nothing to scale
  const scale = fill / size;
  if (scale <= 1) return strokes;
  const [cx, cy] = [(minX + maxX) / 2, (minY + maxY) / 2];
  return strokes.map((stroke) => ({
    ...stroke,
    points: stroke.points.map((p) => ({ x: 0.5 + (p.x - cx) * scale, y: 0.5 + (p.y - cy) * scale })),
  }));
}

// The drawing has hundreds of uneven points; this returns exactly n. Every corner and line end
// gets a drone first (otherwise the tips of a star fall between two drones), the rest is spread
// evenly over the lines between the corners. Between strokes we jump, no connecting line.
export function resample(strokes: Stroke[], n: number): ResampledPoint[] {
  const count = Math.max(0, Math.floor(n));
  const drawn = strokes.filter((stroke) => stroke.points.length > 0);
  if (count === 0 || drawn.length === 0) return [];

  if (totalLength(drawn) === 0) {
    // Only dots: share the drones over the dots.
    return Array.from({ length: count }, (_, i) => {
      const stroke = drawn[i % drawn.length];
      return { ...stroke.points[0], color: stroke.color, corner: true };
    });
  }

  const { anchors, pieces } = cut(drawn);
  // More corners than drones: the sharpest corners and the line ends win.
  const corners = [...anchors].sort((a, b) => b.sharpness - a.sharpness).slice(0, count);
  const result: ResampledPoint[] = corners.map((a) => ({ ...a.point, color: a.color, corner: true }));

  // The other drones one by one to the piece with the biggest gap, so the spacing ends up even.
  for (let left = pieces.length > 0 ? count - result.length : 0; left > 0; left--) {
    let widest = pieces[0];
    for (const piece of pieces) {
      if (piece.length / (piece.inside + 1) > widest.length / (widest.inside + 1)) widest = piece;
    }
    widest.inside++;
  }
  for (const piece of pieces) {
    const gap = piece.length / (piece.inside + 1);
    for (let j = 1; j <= piece.inside; j++) {
      result.push({ ...pointAt(piece.points, gap * j), color: piece.color });
    }
  }
  // Only tiny scribbles (no line left after straightening): share the drones over the corners.
  for (let i = 0; result.length < count; i++) result.push({ ...result[i % corners.length] });
  return result;
}

// How much line (canvas units) the drones can show. canvasScale converts meters to canvas units.
export function maxInkLength(droneCount: number, metersPerUnit = canvasScale()): number {
  if (droneCount <= 0 || metersPerUnit <= 0) return 0;
  return (droneCount * minSpacing()) / metersPerUnit;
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
