import type { Point, Vec3 } from "./types";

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
