import { ROOM } from "@/lib/swarm";

export type PlayArea = "indoor" | "outdoor";

export const CEILING_MIN = 2;
export const CEILING_MAX = 10;
export const MIN_DRONES_TO_DRAW = 10;

export function maxDronesForArea(swarmSize: number, area: PlayArea, ceilingHeight: number) {
  if (area === "outdoor") return swarmSize;
  const usableHeight = Math.max(0, ceilingHeight - 2 * ROOM.margin);
  const usableWidth = ROOM.width - 2 * ROOM.margin;
  const rows = Math.floor(usableHeight / ROOM.minDistV + 1e-9) + 1;
  const cols = Math.floor(usableWidth / ROOM.minDistH + 1e-9) + 1;
  return Math.min(swarmSize, rows * cols);
}
