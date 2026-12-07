"use client";

import { useCallback, useEffect, useState } from "react";
import { createSwarm, handleDroneEvent, heldPoint, writeDroneLog, type SafetyContext, type SwarmDrone } from "@/lib/drone";
import type { Drone } from "@/lib/types";
import { fetchSwarmDrones } from "../swarmOptions";

const PROGRESS_MS = 400;

/** Drones that hold a point of the drawing, and how many of them are there already. */
export type DroneProgress = { held: number; arrived: number };
const NO_PROGRESS: DroneProgress = { held: 0, arrived: 0 };

function buildSwarm(rows: Drone[], ctx: SafetyContext): SwarmDrone[] {
  // Low battery: warn, and a reserve takes over the point of a drone that lands on an empty battery.
  const swarm: SwarmDrone[] = createSwarm(rows, { onEvent: (event) => handleDroneEvent(swarm, event, ctx) });
  return swarm;
}

/**
 * The drones of the chosen swarm as live objects for the sim. The real drone stays a dry run: no `send`
 * here, so its commands never leave the host. `reset` puts every drone back on standby (after an emergency stop).
 */
export function useHostSwarm(swarmId: string, logToDatabase: boolean) {
  const [drones, setDrones] = useState<Drone[] | null>(null);
  const [swarm, setSwarm] = useState<SwarmDrone[]>([]);
  const onLog = logToDatabase ? writeDroneLog : undefined;

  useEffect(() => {
    let alive = true;
    fetchSwarmDrones(swarmId).then((rows) => {
      if (!alive) return;
      setDrones(rows);
      setSwarm(buildSwarm(rows, { swarmId, log: onLog }));
    });
    return () => {
      alive = false;
    };
  }, [swarmId, onLog]);

  const reset = useCallback(() => {
    if (drones) setSwarm(buildSwarm(drones, { swarmId, log: onLog }));
  }, [drones, swarmId, onLog]);

  return { drones, swarm, reset, onLog };
}

/**
 * Reads the drones a few times a second (not every frame) while the drawing is being flown.
 * `turn` keeps a previous round's numbers from showing for a moment.
 */
export function useDroneProgress(swarm: SwarmDrone[], active: boolean, turn: string): DroneProgress {
  const [progress, setProgress] = useState({ turn, ...NO_PROGRESS });

  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => {
      let held = 0;
      let arrived = 0;
      for (const drone of swarm) {
        if (!heldPoint(drone)) continue;
        held++;
        if (!drone.target) arrived++;
      }
      setProgress((p) => (p.turn === turn && p.held === held && p.arrived === arrived ? p : { turn, held, arrived }));
    }, PROGRESS_MS);
    return () => clearInterval(id);
  }, [swarm, active, turn]);

  return active && progress.turn === turn ? progress : NO_PROGRESS;
}
