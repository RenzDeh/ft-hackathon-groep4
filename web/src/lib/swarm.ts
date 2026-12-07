import type { Point, Vec3 } from "./types";

// The room in meters: x = width, y = height (up), z = depth.
// The 3D sim uses the same ROOM, so the sim and the swarm share one room.
export const ROOM = {
  width: 6,
  height: 3,
  depth: 4,
  margin: 0.3, // geofence: distance to walls, floor and ceiling
  minDistH: 0.4, // side by side
  minDistV: 0.5, // above each other (downwash)
  drawPlaneZ: 1, // the drawing hangs as a board at this depth
  standbyFrontZ: 2, // standby grid starts here and runs to the back wall, away from the board
} as const;

const usableWidth = ROOM.width - 2 * ROOM.margin;
const usableHeight = ROOM.height - 2 * ROOM.margin;

// Meters per canvas unit. Same scale for x and y, otherwise a circle becomes an oval.
// resample.ts uses this for the ink bar.
export function canvasScale(): number {
  return Math.min(usableWidth, usableHeight);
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

// Safety net: pushes a point that is too close to a wall back inside the margin.
export function clampToRoom([x, y, z]: Vec3): Vec3 {
  return [
    clamp(x, ROOM.margin, ROOM.width - ROOM.margin),
    clamp(y, ROOM.margin, ROOM.height - ROOM.margin),
    clamp(z, ROOM.margin, ROOM.depth - ROOM.margin),
  ];
}

// Parking spots on the floor at the back of the room. Drones wait here between rounds,
// fly one by one to their point on the board and come back here afterwards.
// y = 0: in standby a drone has landed, so the floor margin does not apply.
export function standbyPositions(count: number): Vec3[] {
  const gap = ROOM.minDistH;
  const cols = Math.floor((ROOM.width - 2 * ROOM.margin) / gap + 1e-9) + 1;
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
