"use client";

import { useMemo } from "react";
import { drawingDronesFrom, maxDrawingDrones, stageFor, type Stage } from "@/lib/swarm";
import type { Drone, GameMode, PlayArea } from "@/lib/types";

/** What a running game says about its stage: from start_round, or the host's Presence before the first round. */
export type SimRound = { droneCount: number; area?: PlayArea; ceilingHeight?: number | null; mode?: GameMode };

/**
 * The stage of the sim: a running game's own (its play area and drones, from start_round, or before the first
 * round we hear from the host's Presence, so a refresh keeps the game outdoors), so the sim flies
 * exactly what the phones' ink allowed. Without a game: every virtual drone draws (minus reserves), indoors when
 * they fit under the classroom's 10 m ceiling, else outdoors.
 */
export function useSimStage(rows: Drone[], round: SimRound | null): Stage {
  const virtual = rows.filter((row) => row.type === "virtual").length;
  const demoCount = drawingDronesFrom(virtual);
  const droneCount = round?.droneCount ?? demoCount;
  const area: PlayArea = round ? (round.area ?? "indoor") : demoCount <= maxDrawingDrones("indoor") ? "indoor" : "outdoor";
  const ceilingHeight = round ? round.ceilingHeight : null;
  const mode = round?.mode;
  return useMemo<Stage>(
    () => stageFor({ area, ceilingHeight, droneCount, mode }),
    [area, ceilingHeight, droneCount, mode],
  );
}
