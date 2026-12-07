import { DEFAULT_STAGE, GEOFENCE, ROOM, standbyPositions, type Stage } from "@/lib/swarm";
import type { Vec3 } from "@/lib/types";

/*
 * The sim draws the stage of `lib/swarm.ts` (Renz): one room for the swarm and
 * the sim. Room coordinates, in metres: x = width (0 at the left side, seen
 * from the audience), y = height, z = depth (0 at the audience). Indoors the
 * stage is the classroom with the ceiling of the host setup, outdoors an open
 * field; in both the board grows with the drones (stageFor).
 */

export { GEOFENCE, ROOM };

/** Eye height of a standing person, in metres. */
export const EYE_HEIGHT = 1.7;

/** Size of a box between two corners, in metres, for labels. */
export function boxSize(min: Vec3, max: Vec3): Vec3 {
  return [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
}

/**
 * Room coordinates to Three.js scene coordinates for the classroom: centred on
 * the origin, and z turned around so the audience (room z = 0) looks along -z
 * like the default Three.js camera. Without the turn, a drawing would look
 * mirrored to the audience. The classroom is always 16 × 36 m, only its
 * ceiling changes, so this holds for every indoor stage.
 */
export function toScene([x, y, z]: Vec3): Vec3 {
  return [x - ROOM.width / 2, y, ROOM.depth / 2 - z];
}

/**
 * Height of the camera at the start indoors: well above the audience, like a
 * balcony, so the line of sight to the board passes over the student desks and
 * chairs and they stay out of the picture. A low ceiling lowers it.
 */
export const CAMERA_HEIGHT = 6;

/** A drone is drawn bigger on a big board, so a drawing of 25 m still reads from the audience. */
const DRONE_SCALE_PER_METRE = 1 / 5;

/** Everything the 3D view needs to know about one stage, in scene coordinates where it says so. */
export type SimScene = {
  stage: Stage;
  toScene: (point: Vec3) => Vec3;
  /** Corners the camera keeps in view: the flight zone, or outdoors the board and the standby grid. Scene coordinates. */
  stagePoints: Vec3[];
  /** Where the camera starts and looks (the middle of the board). Scene coordinates. */
  cameraStart: Vec3;
  cameraTarget: Vec3;
  /** Size of a drone in the view: 1 on a board up to 5 m. */
  droneScale: number;
  /** The floor under the standby grid, with one spacing around it. Scene coordinates. */
  standbyPad: { center: Vec3; width: number; depth: number };
};

function corners(min: Vec3, max: Vec3, toScene: (point: Vec3) => Vec3): Vec3[] {
  return [min[0], max[0]].flatMap((x) => [min[1], max[1]].flatMap((y) => [min[2], max[2]].map((z) => toScene([x, y, z]))));
}

/** The 3D view of a stage, with `swarmSize` drones on its standby grid. */
export function sceneOf(stage: Stage = DEFAULT_STAGE, swarmSize = stage.droneCount): SimScene {
  const { room, board, geofence } = stage;
  const map = ([x, y, z]: Vec3): Vec3 => [x - room.width / 2, y, room.depth / 2 - z];
  const outdoor = stage.area === "outdoor";

  const spots = standbyPositions(Math.max(swarmSize, 1), stage);
  const xs = spots.map((p) => p[0]);
  const zs = spots.map((p) => p[2]);
  const gap = ROOM.minDistH;
  const pad = { x0: Math.min(...xs) - gap, x1: Math.max(...xs) + gap, z0: Math.min(...zs) - gap, z1: Math.max(...zs) + gap };

  const boardTop = board.min[1] + board.size;
  const centre: Vec3 = [board.min[0] + board.size / 2, board.min[1] + board.size / 2, board.min[2]];
  // Indoors the whole flight zone at the back of the room; outdoors only what is there (the zone behind the board is big).
  const stagePoints = outdoor
    ? corners(
        [Math.min(board.min[0], pad.x0) - 1, 0, board.min[2] - 1],
        [Math.max(board.min[0] + board.size, pad.x1) + 1, boardTop + 1, pad.z1 + 1],
        map,
      )
    : corners(geofence.min, geofence.max, map);
  const cameraStart: Vec3 = outdoor
    ? [room.width / 2, Math.max(EYE_HEIGHT, board.min[1] + board.size * 0.3), 0]
    : [room.width / 2, Math.min(CAMERA_HEIGHT, room.height - 0.5), 0.6];

  return {
    stage,
    toScene: map,
    stagePoints,
    cameraStart: map(cameraStart),
    cameraTarget: map(centre),
    droneScale: Math.max(1, board.size * DRONE_SCALE_PER_METRE),
    standbyPad: {
      center: map([(pad.x0 + pad.x1) / 2, 0.01, (pad.z0 + pad.z1) / 2]),
      width: pad.x1 - pad.x0,
      depth: pad.z1 - pad.z0,
    },
  };
}
