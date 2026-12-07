import { resample, totalLength } from "./resample";
import type { Point, Stroke, Vec3 } from "./types";

// The room in meters: x = width, y = height (up), z = depth (0 = the front wall, where the audience is).
// The 3D sim uses the same ROOM, so the sim and the swarm share one room.
// A long, high classroom: the swarm waits at the back wall, the board hangs just in front of it,
// and the camera of the sim stands far away at the front.
export const ROOM = {
  width: 16,
  height: 10,
  depth: 36,
  margin: 0.3, // distance to walls, floor and ceiling
  minDistH: 0.4, // side by side
  minDistV: 0.5, // above each other (downwash)
  drawPlaneZ: 31, // the drawing hangs as a board at this depth, just in front of the standby grid
  boardSize: 5, // the board is at most this big, so 50 drones still have ink for a drawing
  standbyFrontZ: 32.5, // standby grid starts here and runs to the back wall, away from the board
  standbyColumns: 10, // at most this many drones side by side in the standby grid
} as const;

// The geofence: the flight zone at the back of the room, around the board and the standby grid.
// Drones never leave it. It stays clear of the cupboards and furniture along the walls, and keeps
// ROOM.margin from the back wall and the ceiling. It starts at the floor, because the standby
// grid is on the floor (landed); a flying point keeps ROOM.margin from the floor (clampToRoom).
export const GEOFENCE: { min: Vec3; max: Vec3 } = {
  min: [3, 0, 27],
  max: [ROOM.width - 3, ROOM.height - ROOM.margin, ROOM.depth - ROOM.margin],
};

const usableWidth = ROOM.width - 2 * ROOM.margin;
const usableHeight = ROOM.height - 2 * ROOM.margin;

// Meters per canvas unit. Same scale for x and y, otherwise a circle becomes an oval.
// resample.ts uses this for the ink bar.
export function canvasScale(): number {
  return Math.min(usableWidth, usableHeight, ROOM.boardSize);
}

// resample picks the points on the drawing (0..1), canvasToRoom turns them into meters in the room.
// Canvas y goes down, room y goes up: hence 1 - y.
export function canvasToRoom(point: Point): Vec3 {
  const scale = canvasScale();
  const offsetX = ROOM.margin + (usableWidth - scale) / 2;
  const offsetY = ROOM.margin + (usableHeight - scale) / 2;
  return clampToRoom([offsetX + point.x * scale, offsetY + (1 - point.y) * scale, ROOM.drawPlaneZ]);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

// Safety net: pushes a point outside the geofence back inside it.
export function clampToRoom([x, y, z]: Vec3): Vec3 {
  return [
    clamp(x, GEOFENCE.min[0], GEOFENCE.max[0]),
    clamp(y, Math.max(GEOFENCE.min[1], ROOM.margin), GEOFENCE.max[1]),
    clamp(z, GEOFENCE.min[2], GEOFENCE.max[2]),
  ];
}

// Parking spots on the floor at the back of the room. Drones wait here between rounds,
// fly one by one to their point on the board and come back here afterwards.
// y = 0: in standby a drone has landed, so the floor margin does not apply.
export function standbyPositions(count: number): Vec3[] {
  const gap = ROOM.minDistH;
  const cols = Math.min(Math.floor((ROOM.width - 2 * ROOM.margin) / gap + 1e-9) + 1, ROOM.standbyColumns);
  const rows = Math.floor((ROOM.depth - ROOM.margin - ROOM.standbyFrontZ) / gap + 1e-9) + 1; // 1e-9: rounding, e.g. 1.6 / 0.4 = 3.9999
  if (count > cols * rows) throw new Error(`Room too small for ${count} drones`);

  // Center the grid in x; fill rows from the back wall forward.
  const startX = ROOM.margin + (ROOM.width - 2 * ROOM.margin - (cols - 1) * gap) / 2;
  const backZ = ROOM.depth - ROOM.margin;
  return Array.from({ length: count }, (_, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    return [startX + col * gap, 0, backZ - row * gap];
  });
}

// Too close = inside an ellipse: wider sideways (minDistH) than vertically (minDistV),
// because a drone pushes air down onto anything below it (downwash).
export function tooClose(a: Vec3, b: Vec3): boolean {
  const dh = Math.hypot(a[0] - b[0], a[2] - b[2]);
  const dy = a[1] - b[1];
  return (dh / ROOM.minDistH) ** 2 + (dy / ROOM.minDistV) ** 2 < 1;
}

export function findConflicts(points: Vec3[]): [number, number][] {
  const conflicts: [number, number][] = [];
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (tooClose(points[i], points[j])) conflicts.push([i, j]);
    }
  }
  return conflicts;
}

// Keeps a point only if it is far enough from every point kept before it.
// Returns indices, so the caller can keep the color that belongs to each point.
export function conflictFreeIndices(points: Vec3[]): number[] {
  const kept: number[] = [];
  points.forEach((point, i) => {
    if (kept.every((k) => !tooClose(points[k], point))) kept.push(i);
  });
  return kept;
}

// Removed points get no drone: those drones stay in standby.
export function removeConflicts(points: Vec3[]): Vec3[] {
  return conflictFreeIndices(points).map((i) => points[i]);
}

// Every drone needs at least this much line (meters), otherwise neighbours on a line fly too close.
// A function, not a constant: resample.ts and swarm.ts import each other.
export function minSpacing(): number {
  return Math.max(ROOM.minDistH, ROOM.minDistV);
}

export type DroneAt = { id: string; position: Vec3 };
export type Assignment = { droneId: string; target: Vec3 };
export type Flight = Assignment & { color?: string; startAt: number };

function distance3(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

// Each target gets the nearest drone that is still free. Same order as targets.
export function assignGreedy(drones: DroneAt[], targets: Vec3[]): Assignment[] {
  const free = [...drones];
  const result: Assignment[] = [];
  for (const target of targets) {
    if (free.length === 0) break;
    let best = 0;
    for (let i = 1; i < free.length; i++) {
      if (distance3(free[i].position, target) < distance3(free[best].position, target)) best = i;
    }
    result.push({ droneId: free[best].id, target });
    free.splice(best, 1);
  }
  return result;
}

// One by one: the drone with the longest flight leaves first, the next one delayMs later.
// startAt is in ms from the start of the build, so the caller adds its own clock.
export function launchSchedule(
  assignments: Assignment[],
  drones: DroneAt[],
  delayMs = 200,
): Flight[] {
  const home = new Map(drones.map((d) => [d.id, d.position]));
  const flightLength = (a: Assignment) => distance3(home.get(a.droneId) ?? a.target, a.target);
  return [...assignments]
    .sort((a, b) => flightLength(b) - flightLength(a))
    .map((a, i) => ({ ...a, startAt: i * delayMs }));
}

// Back to standby after a round: last out, first in, so nobody flies through the drawing.
export function returnSchedule(flights: Flight[], drones: DroneAt[], delayMs = 200): Flight[] {
  const home = new Map(drones.map((d) => [d.id, d.position]));
  return [...flights]
    .sort((a, b) => b.startAt - a.startAt)
    .map((f, i) => ({ droneId: f.droneId, target: home.get(f.droneId) ?? f.target, startAt: i * delayMs }));
}

// The whole chain for one drawing: strokes -> points -> meters -> no conflicts -> drones -> schedule.
// Drones without a point stay in standby (idle).
export function planDrawing(
  strokes: Stroke[],
  drones: { id: string }[],
  delayMs = 200,
): { flights: Flight[]; idle: string[]; standby: DroneAt[] } {
  const homes = standbyPositions(drones.length);
  const standby = drones.map((d, i) => ({ id: d.id, position: homes[i] }));

  // Never more drones than the line can hold at minimum spacing, otherwise #19 would cut holes in it.
  const meters = totalLength(strokes) * canvasScale();
  const count = Math.min(drones.length, Math.floor(meters / minSpacing()));

  const points = resample(strokes, count);
  const positions = points.map((p) => clampToRoom(canvasToRoom(p)));
  // resample puts the corners first, so when two points are too close the corner stays.
  const keep = conflictFreeIndices(positions);
  const targets = keep.map((i) => positions[i]);
  const colors = keep.map((i) => points[i].color);

  const assignments = assignGreedy(standby, targets);
  const color = new Map(assignments.map((a, i) => [a.droneId, colors[i]]));
  const flights = launchSchedule(assignments, standby, delayMs).map((f) => ({
    ...f,
    color: color.get(f.droneId),
  }));
  const busy = new Set(flights.map((f) => f.droneId));
  return { flights, idle: drones.filter((d) => !busy.has(d.id)).map((d) => d.id), standby };
}
