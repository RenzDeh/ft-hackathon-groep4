import { canvasScale, GEOFENCE, ROOM } from "@/lib/swarm";
import type { Vec3 } from "@/lib/types";

/*
 * The sim draws the room of `lib/swarm.ts` (Renz): one room for the swarm and
 * the sim. Room coordinates, in metres: x = width (0 at the left wall, seen
 * from the audience), y = height, z = depth (0 at the front wall, where the
 * audience is).
 */

export { GEOFENCE, ROOM };

/** Eye height of a standing person, in metres. */
export const EYE_HEIGHT = 1.7;

/** The drawing board in `canvasToRoom`: centred in x and y, at depth drawPlaneZ. Room coordinates. */
export const BOARD = (() => {
  const size = canvasScale();
  const left = ROOM.margin + (ROOM.width - 2 * ROOM.margin - size) / 2;
  const bottom = ROOM.margin + (ROOM.height - 2 * ROOM.margin - size) / 2;
  return { min: [left, bottom, ROOM.drawPlaneZ] as Vec3, size };
})();

/** Size of a box between two corners, in metres, for labels. */
export function boxSize(min: Vec3, max: Vec3): Vec3 {
  return [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
}

/**
 * Room coordinates to Three.js scene coordinates: the room centred on the
 * origin, and z turned around so the audience (room z = 0) looks along -z
 * like the default Three.js camera. Without the turn, a drawing would look
 * mirrored to the audience.
 */
export function toScene([x, y, z]: Vec3): Vec3 {
  return [x - ROOM.width / 2, y, ROOM.depth / 2 - z];
}

/**
 * The stage the camera keeps in view: the flight zone (geofence) at the back
 * of the room, with the board, the swarm and the floor in front of it. Scene
 * coordinates.
 */
export const STAGE_POINTS_SCENE: Vec3[] = [GEOFENCE.min[0], GEOFENCE.max[0]].flatMap((x) =>
  [GEOFENCE.min[1], GEOFENCE.max[1]].flatMap((y) => [GEOFENCE.min[2], GEOFENCE.max[2]].map((z) => toScene([x, y, z]))),
);

/**
 * Height of the camera at the start: well above the audience, like a balcony,
 * so the line of sight to the board passes over the student desks and chairs
 * and they stay out of the picture.
 */
export const CAMERA_HEIGHT = 6;

/** Where the camera starts: far away at the front wall, where the audience is, raised above the desks. Scene coordinates. */
export const CAMERA_START_SCENE: Vec3 = toScene([ROOM.width / 2, CAMERA_HEIGHT, 0.6]);

/** Where the camera looks: the middle of the drawing board. Scene coordinates. */
export const CAMERA_TARGET_SCENE: Vec3 = toScene([
  BOARD.min[0] + BOARD.size / 2,
  BOARD.min[1] + BOARD.size / 2,
  ROOM.drawPlaneZ,
]);
