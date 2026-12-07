import { fitToBoard, resample, totalLength } from "./resample";
import { CEILING_MAX, CEILING_MIN, MAX_DRONES, type GameMode, type PlayArea, type Point, type Stroke, type Vec3 } from "./types";

// The room in meters: x = width, y = height (up), z = depth (0 = the front wall, where the audience is).
// The 3D sim uses the same numbers, so the sim and the swarm share one room.
// Indoors: a long classroom: the swarm waits at the back wall, the board hangs just in front of it,
// and the camera of the sim stands far away at the front. The ceiling comes from the host setup.
export const ROOM = {
  width: 16,
  height: CEILING_MAX, // the highest ceiling; stageFor uses the real one
  depth: 36,
  margin: 0.3, // distance to walls, floor and ceiling
  minDistH: 0.4, // side by side
  minDistV: 0.5, // above each other (downwash)
  drawPlaneZ: 31, // the drawing hangs as a board at this depth, just in front of the standby grid
  standbyFrontZ: 31.5, // the standby grid runs from the back wall to here, never into the board
  standbyColumns: 10, // indoors at most this many drones side by side, until the rows run out
} as const;

// Indoors the flight zone stays clear of the cupboards and furniture along the walls (x 3 to 13, from z 27).
const INDOOR_FENCE = { left: 3, right: ROOM.width - 3, front: 27 };

// Every drone needs at least this much line (meters), otherwise neighbours on a line fly too close.
// A function, not a constant: resample.ts and swarm.ts import each other.
export function minSpacing(): number {
  return Math.max(ROOM.minDistH, ROOM.minDistV);
}

// ---- Stage: where the drones fly, and how big the drawing is ----
//
// Detail comes from the board size: at 50 cm between drones, a 5 m board is only 10 drones wide.
// So the board grows with the drones: droneCount drones always give about INK_TARGET board widths
// of line (the ink), and more drones give a bigger board, so more detail. The room caps it:
// indoors the ceiling, outdoors MAX_BOARD_OUTDOOR. The phone's ink, the flight plan and the 3D sim
// all take the board from stageFor, so they always agree.

/** Board widths of line the drawer gets when the board can grow freely. */
export const INK_TARGET = 5;
/** Never more ink than this (board widths): when the room caps the board, it caps the drones too. */
export const INK_MAX = 10;
export const MIN_BOARD = 2; // m
export const MAX_BOARD_OUTDOOR = 40; // m
/**
 * Repeat mode: the board is as big as the area allows, up to this (m). A line of drones flies the path,
 * so the board does not depend on how many drones fly.
 */
export const REPEAT_BOARD_MAX = 10;
/** Repeat mode: how much path the drawer gets (board widths). A circle over the whole board is about 3. */
export const REPEAT_INK = INK_TARGET;
/** Max speed of a virtual drone (m/s). Outdoors the flights are 20+ m: show drones fly 3 to 5 m/s. */
export const SPEED = { indoor: 1, outdoor: 4 } as const;

// Outdoors: an open field. The board hangs above the grass, the swarm waits on the ground behind it.
const OUTDOOR = {
  boardBottom: 2, // m above the ground
  side: 12, // field on each side of the board
  sky: 8, // field height above the board (for the sim)
  standbyGap: 1.5, // from the board to the first standby row
  behind: 12, // flight zone behind the board, for the standby grid
  minAudience: 15, // audience at least this far from the board
};

export type Stage = {
  area: PlayArea;
  /** Indoors only; null outdoors. */
  ceilingHeight: number | null;
  /** Drones that draw (the ink). */
  droneCount: number;
  /** Indoors the classroom, outdoors the field the sim shows. */
  room: { width: number; height: number; depth: number };
  /** The flight zone: drones never leave it. Starts at the floor (the standby grid is landed). */
  geofence: { min: Vec3; max: Vec3 };
  /** The drawing: bottom left corner (seen from the audience), at its depth, and its size in meters. */
  board: { min: Vec3; size: number };
  /**
   * Standby grid on the floor: x range, the first row's z, the step to the next row, how many columns it
   * prefers (compact) and how many rows fit. It only gets wider than `columns` when the rows are full.
   */
  standby: { minX: number; maxX: number; startZ: number; step: number; columns: number; rows: number };
  maxSpeed: number;
};

export type StageInput = {
  area?: PlayArea | null;
  ceilingHeight?: number | null;
  droneCount: number;
  /** Repeat gets a big board (REPEAT_BOARD_MAX); missing or any other mode: the board grows with the drones. */
  mode?: GameMode | null;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function ceilingOf(ceilingHeight: number | null | undefined): number {
  return clamp(ceilingHeight ?? CEILING_MAX, CEILING_MIN, CEILING_MAX);
}

/** The biggest board this area allows, in meters. */
export function maxBoardSize(area: PlayArea, ceilingHeight?: number | null): number {
  if (area === "outdoor") return MAX_BOARD_OUTDOOR;
  const width = INDOOR_FENCE.right - INDOOR_FENCE.left - 2 * ROOM.margin;
  return Math.min(width, ceilingOf(ceilingHeight) - 2 * ROOM.margin);
}

/** Board size for droneCount drones: about INK_TARGET board widths of line, within the area's limits. */
export function boardSizeFor(area: PlayArea, ceilingHeight: number | null | undefined, droneCount: number): number {
  const max = maxBoardSize(area, ceilingHeight);
  const wanted = (Math.max(0, droneCount) * minSpacing()) / INK_TARGET;
  return clamp(wanted, Math.min(MIN_BOARD, max), max);
}

/** Repeat mode's board: as big as the area allows, at most REPEAT_BOARD_MAX. */
export function repeatBoardSize(area: PlayArea, ceilingHeight: number | null | undefined): number {
  return Math.min(REPEAT_BOARD_MAX, maxBoardSize(area, ceilingHeight));
}

/** The most drones that can draw in this area (more would give more than INK_MAX board widths of ink). */
export function maxDrawingDrones(area: PlayArea, ceilingHeight?: number | null): number {
  return Math.min(MAX_DRONES, Math.floor((INK_MAX * maxBoardSize(area, ceilingHeight)) / minSpacing() + 1e-9));
}

/** Spare drones on standby that take over after a crash or an empty battery: 10%, at least 2. */
export function reserveCount(drawing: number): number {
  return drawing <= 0 ? 0 : Math.max(2, Math.ceil(drawing * 0.1));
}

/** How many of `virtual` drones can draw, keeping their reserves. */
export function drawingDronesFrom(virtual: number): number {
  let n = Math.max(0, virtual);
  while (n > 0 && n + reserveCount(n) > virtual) n--;
  return n;
}

export function stageFor({ area: givenArea, ceilingHeight, droneCount, mode }: StageInput): Stage {
  const area = givenArea ?? "indoor";
  const size =
    mode === "repeat" ? repeatBoardSize(area, ceilingHeight) : boardSizeFor(area, ceilingHeight, droneCount);
  const gap = ROOM.minDistH;

  if (area === "outdoor") {
    const z = Math.max(OUTDOOR.minAudience, 1.5 * size + 5);
    const width = size + 2 * OUTDOOR.side;
    const left = OUTDOOR.side;
    const bottom = OUTDOOR.boardBottom;
    const standbyWidth = Math.max(size, 4);
    return {
      area,
      ceilingHeight: null,
      droneCount,
      room: { width, height: bottom + size + OUTDOOR.sky, depth: z + OUTDOOR.behind + 4 },
      geofence: {
        min: [left - 2, 0, z - 2],
        max: [left + size + 2, bottom + size + 2, z + OUTDOOR.behind],
      },
      board: { min: [left, bottom, z], size },
      standby: {
        minX: width / 2 - standbyWidth / 2,
        maxX: width / 2 + standbyWidth / 2,
        startZ: z + OUTDOOR.standbyGap,
        step: gap,
        // Outdoors as wide as the board: short flights up, a shallow grid.
        columns: Infinity,
        rows: Math.floor((OUTDOOR.behind - OUTDOOR.standbyGap) / gap + 1e-9) + 1,
      },
      maxSpeed: SPEED.outdoor,
    };
  }

  const ceiling = ceilingOf(ceilingHeight);
  const back = ROOM.depth - ROOM.margin;
  return {
    area,
    ceilingHeight: ceiling,
    droneCount,
    room: { width: ROOM.width, height: ceiling, depth: ROOM.depth },
    // Keeps ROOM.margin from the back wall and the ceiling; a flying point also keeps it from the floor (clampToRoom).
    geofence: {
      min: [INDOOR_FENCE.left, 0, INDOOR_FENCE.front],
      max: [INDOOR_FENCE.right, ceiling - ROOM.margin, back],
    },
    // Centred in x and in the height between floor and ceiling margin.
    board: {
      min: [ROOM.width / 2 - size / 2, ROOM.margin + (ceiling - 2 * ROOM.margin - size) / 2, ROOM.drawPlaneZ],
      size,
    },
    standby: {
      minX: INDOOR_FENCE.left + ROOM.margin,
      maxX: INDOOR_FENCE.right - ROOM.margin,
      startZ: back,
      step: -gap,
      columns: ROOM.standbyColumns,
      rows: Math.floor((back - ROOM.standbyFrontZ) / gap + 1e-9) + 1,
    },
    maxSpeed: SPEED.indoor,
  };
}

/** The classroom with its highest ceiling and the 50 drones of the demo swarm: the default everywhere. */
export const DEFAULT_STAGE: Stage = stageFor({ area: "indoor", ceilingHeight: CEILING_MAX, droneCount: 50 });

/** The geofence of the default stage. */
export const GEOFENCE = DEFAULT_STAGE.geofence;

// Meters per canvas unit: the board size. Same scale for x and y, otherwise a circle becomes an oval.
// resample.ts uses this for the ink bar.
export function canvasScale(stage: Stage = DEFAULT_STAGE): number {
  return stage.board.size;
}

// resample picks the points on the drawing (0..1), canvasToRoom turns them into meters in the room.
// Canvas y goes down, room y goes up: hence 1 - y.
export function canvasToRoom(point: Point, stage: Stage = DEFAULT_STAGE): Vec3 {
  const { min, size } = stage.board;
  return clampToRoom([min[0] + point.x * size, min[1] + (1 - point.y) * size, min[2]], stage);
}

// Safety net: pushes a point outside the geofence back inside it.
export function clampToRoom([x, y, z]: Vec3, stage: Stage = DEFAULT_STAGE): Vec3 {
  const { min, max } = stage.geofence;
  return [clamp(x, min[0], max[0]), clamp(y, Math.max(min[1], ROOM.margin), max[1]), clamp(z, min[2], max[2])];
}

// Parking spots on the floor behind the board. Drones wait here between rounds,
// fly to their point on the board and come back here afterwards.
// y = 0: in standby a drone has landed, so the floor margin does not apply.
// Rows fill away from the board's side: indoors from the back wall forward, outdoors from the board backward.
export function standbyPositions(count: number, stage: Stage = DEFAULT_STAGE): Vec3[] {
  const gap = ROOM.minDistH;
  const { minX, maxX, startZ, step, columns, rows } = stage.standby;
  const maxCols = Math.max(1, Math.floor((maxX - minX) / gap + 1e-9) + 1); // 1e-9: rounding, e.g. 1.6 / 0.4 = 3.9999
  // Compact: the preferred width, wider only when that many rows can't hold everyone.
  const cols = Math.min(maxCols, Math.max(Math.min(columns, maxCols), Math.ceil(count / rows)));
  const used = Math.min(cols, Math.max(count, 1));
  const startX = (minX + maxX) / 2 - ((used - 1) * gap) / 2;
  return Array.from({ length: count }, (_, i) => [startX + (i % cols) * gap, 0, startZ + Math.floor(i / cols) * step]);
}

/** Time between two drones leaving (ms): 200 ms, shorter for a big swarm, so a drawing builds in about 6 s. */
export function launchDelay(drones: number): number {
  return drones > 30 ? 6000 / drones : 200;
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

export type DroneAt = { id: string; position: Vec3 };
export type Assignment = { droneId: string; target: Vec3 };
export type Flight = Assignment & { color?: string; startAt: number };

export function distance3(a: Vec3, b: Vec3): number {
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

// How many drones fly a drawing: one per minSpacing of line, never more than `available`.
// With the full ink of the stage this is exactly stage.droneCount.
export function dronesForLine(strokes: Stroke[], available: number, stage: Stage = DEFAULT_STAGE): number {
  const meters = totalLength(strokes) * canvasScale(stage);
  return Math.max(0, Math.min(available, Math.floor(meters / minSpacing() + 1e-9)));
}

// The whole chain for one drawing: strokes -> points -> meters -> no conflicts -> drones -> schedule.
// Drones without a point stay in standby (idle).
export function planDrawing(
  drawn: Stroke[],
  drones: { id: string }[],
  delayMs = 200,
  stage: Stage = DEFAULT_STAGE,
): { flights: Flight[]; idle: string[]; standby: DroneAt[] } {
  const homes = standbyPositions(drones.length, stage);
  const standby = drones.map((d, i) => ({ id: d.id, position: homes[i] }));

  // Never more drones than the line can hold at minimum spacing, otherwise #19 would cut holes in it.
  const strokes = fitToBoard(drawn);
  const count = dronesForLine(strokes, Math.min(drones.length, stage.droneCount), stage);

  const points = resample(strokes, count);
  const positions = points.map((p) => canvasToRoom(p, stage));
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

// ---- Repeat mode: a few drones fly the drawn path over and over, as a loop ----

export type LoopPlan = {
  /** The path in meters, closed: the last point is the first again. */
  path: Vec3[];
  /** Distance along the path to every point of `path` (meters), so cumulative[last] = length. */
  cumulative: number[];
  length: number;
  /** Where each drone starts on the loop (meters along the path). One entry per flying drone. */
  offsets: number[];
  speed: number; // m/s
};

const LOOP_CHECK_STEP = 0.1; // m: how finely the safety check walks along the loop

// The point `along` meters into the loop (it wraps around, so any number works).
function pointOnLoop(plan: LoopPlan, along: number): Vec3 {
  const { path, cumulative, length } = plan;
  if (path.length === 1 || length === 0) return path[0];
  const s = ((along % length) + length) % length;
  // Binary search for the piece of path that holds s.
  let lo = 0;
  let hi = cumulative.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cumulative[mid] <= s) lo = mid;
    else hi = mid;
  }
  const piece = cumulative[hi] - cumulative[lo];
  const t = piece === 0 ? 0 : (s - cumulative[lo]) / piece;
  const [a, b] = [path[lo], path[hi]];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

// Where every drone of the loop is at tSec seconds after the start. Same order as plan.offsets.
export function loopPositions(plan: LoopPlan, tSec: number): Vec3[] {
  return plan.offsets.map((offset) => pointOnLoop(plan, offset + plan.speed * tSec));
}

// Can these drones fly the loop forever without coming too close? They all move at the same speed,
// so after one lap everything repeats: checking one lap covers the whole flight.
// Catches crossings (an 8: the head of the line meets its tail) and narrow bends.
function loopIsSafe(plan: LoopPlan): boolean {
  if (plan.offsets.length < 2) return true;
  const steps = Math.max(1, Math.ceil(plan.length / LOOP_CHECK_STEP));
  for (let step = 0; step <= steps; step++) {
    const positions = plan.offsets.map((offset) => pointOnLoop(plan, offset + (plan.length * step) / steps));
    if (findConflicts(positions).length > 0) return false;
  }
  return true;
}

/** Repeat mode: the line of drones covers about this share of the loop, enough to read the shape while it moves. */
export const LINE_SHARE = 0.3;
/** Repeat mode: never fewer drones than this in the line (when the loop is long enough). */
export const MIN_LINE = 3;
// Gaps to try between two drones in the line: minSpacing first. On a bend the straight distance is a bit
// shorter than along the path, so a wider gap is sometimes needed (the sharp tips of a star need about 3x).
const LINE_GAPS = [1, 1.05, 1.1, 1.2, 1.35, 1.5, 2, 2.5, 3];

// The drawn path as a loop: strokes -> meters -> end joined to the start. The drones fly it as a line,
// one behind the other at minSpacing, as if a pen draws the shape over and over (like a line animation):
// they don't cover the whole shape. The line is about LINE_SHARE of the loop, so the shape stays clear:
// a small loop gets a short line, a big loop more drones, never more than droneCount.
// If the path crosses itself (an 8), the head of the line could meet its tail on the crossing:
// then the drones fly a bit further apart, and if that does not help, the line gets one drone shorter.
export function planLoop(
  strokes: Stroke[],
  droneCount: number,
  stage: Stage = DEFAULT_STAGE,
  speed: number = SPEED.indoor,
): LoopPlan {
  const path: Vec3[] = [];
  for (const stroke of fitToBoard(strokes)) {
    for (const point of stroke.points) {
      const p = canvasToRoom(point, stage);
      const last = path[path.length - 1];
      if (!last || distance3(last, p) > 1e-6) path.push(p);
    }
  }
  const empty: LoopPlan = { path, cumulative: path.map(() => 0), length: 0, offsets: [], speed: 0 };
  if (path.length < 2) return empty;
  path.push(path[0]); // close the loop

  const cumulative = [0];
  for (let i = 1; i < path.length; i++) cumulative.push(cumulative[i - 1] + distance3(path[i - 1], path[i]));
  const length = cumulative[cumulative.length - 1];
  const base = { path, cumulative, length, speed: Math.min(speed, stage.maxSpeed) };

  const fits = Math.floor(length / minSpacing() + 1e-9);
  const wanted = Math.max(MIN_LINE, Math.round((length * LINE_SHARE) / minSpacing()));
  const most = Math.max(0, Math.min(Math.floor(droneCount), fits, wanted));
  for (let n = most; n > 0; n--) {
    for (const gap of LINE_GAPS.map((k) => k * minSpacing())) {
      if (gap * n > length) break;
      const plan = { ...base, offsets: Array.from({ length: n }, (_, d) => d * gap) };
      if (loopIsSafe(plan)) return plan;
    }
  }
  return { ...empty, path, cumulative, length };
}
