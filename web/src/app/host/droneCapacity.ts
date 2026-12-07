import { drawingDronesFrom, maxDrawingDrones, ROOM } from "@/lib/swarm";
import type { PlayArea } from "@/lib/types";

export type { PlayArea };
export { CEILING_MAX, CEILING_MIN } from "@/lib/types";
export const MIN_DRONES_TO_DRAW = 10;

export function droneRows(ceilingHeight: number) {
  const usableHeight = Math.max(0, ceilingHeight - 2 * ROOM.margin);
  return Math.floor(usableHeight / ROOM.minDistV + 1e-9) + 1;
}

export function droneCols() {
  const usableWidth = ROOM.width - 2 * ROOM.margin;
  return Math.floor(usableWidth / ROOM.minDistH + 1e-9) + 1;
}

/**
 * Drones that can draw: the virtual ones (the real drone only connects, dry run), minus the reserves that wait for
 * a crash, and no more than the play area holds. Indoors the ceiling caps the board, so the drones (swarm.ts).
 */
export function maxDronesForArea(virtual: number, area: PlayArea, ceilingHeight: number) {
  return Math.min(drawingDronesFrom(virtual), maxDrawingDrones(area, ceilingHeight));
}
