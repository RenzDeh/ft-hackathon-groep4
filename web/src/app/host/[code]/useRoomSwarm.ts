"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createSwarm,
  gameDrones,
  handleDroneEvent,
  heldPoint,
  writeDroneLog,
  type SafetyContext,
  type SwarmDrone,
} from "@/lib/drone";
import type { Stage } from "@/lib/swarm";
import type { Drone } from "@/lib/types";
import { fetchSwarmDrones } from "../swarmOptions";
import { ROOM_HEARTBEAT_MS, type RoomProgress } from "./roomLink";

function buildSwarm(rows: Drone[], ctx: SafetyContext, stage: Stage): SwarmDrone[] {
  // Low battery: warn, and a reserve takes over the point of a drone that lands on an empty battery.
  const swarm: SwarmDrone[] = createSwarm(rows, { onEvent: (event) => handleDroneEvent(swarm, event, ctx), stage });
  return swarm;
}

/**
 * The drones of the game as live objects for the room sim: the real drone, the `stage.droneCount` drawing drones and
 * their reserves (gameDrones), on the standby spots of the stage. The real drone stays a dry run: no `send` here, so
 * its commands never leave the laptop. `reset` puts every drone back on standby (after an emergency stop).
 */
export function useRoomSwarm(swarmId: string | null, logToDatabase: boolean, stage: Stage) {
  const [drones, setDrones] = useState<Drone[] | null>(null);
  const [swarm, setSwarm] = useState<SwarmDrone[]>([]);
  const onLog = logToDatabase ? writeDroneLog : undefined;

  useEffect(() => {
    if (!swarmId) return;
    let alive = true;
    fetchSwarmDrones(swarmId).then((all) => {
      if (!alive) return;
      const rows = gameDrones(all, stage.droneCount);
      setDrones(rows);
      setSwarm(buildSwarm(rows, { swarmId, log: onLog }, stage));
    });
    return () => {
      alive = false;
    };
  }, [swarmId, onLog, stage]);

  const reset = useCallback(() => {
    if (drones && swarmId) setSwarm(buildSwarm(drones, { swarmId, log: onLog }, stage));
  }, [drones, swarmId, onLog, stage]);

  return { drones, swarm, reset, onLog };
}

/**
 * Counts the drones a few times a second (not every frame) and reports to the host screen; also the heartbeat
 * that tells the host the room is open. Call `startReturn` when the drones are sent home.
 */
export function useReportProgress(swarm: SwarmDrone[], report: (progress: RoomProgress) => void) {
  const returning = useRef(0);
  const send = useRef(report);
  useEffect(() => {
    send.current = report;
  });

  useEffect(() => {
    const id = setInterval(() => {
      let held = 0;
      let arrived = 0;
      let away = 0;
      for (const drone of swarm) {
        if (drone.status === "flying" && !drone.stopped) away++;
        if (!heldPoint(drone)) continue;
        held++;
        if (!drone.target) arrived++;
      }
      returning.current = Math.max(returning.current, away);
      send.current({ held, arrived, away, returning: returning.current });
    }, ROOM_HEARTBEAT_MS);
    return () => clearInterval(id);
  }, [swarm]);

  return useCallback(() => {
    returning.current = 0;
  }, []);
}
