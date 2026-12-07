"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SUPABASE_CONFIGURED } from "@/components/admin/useDroneLogs";
import {
  createSwarm,
  handleDroneEvent,
  RealDrone,
  SimDrone,
  type DroneEvent,
  type DroneLogInput,
  type SwarmDrone,
} from "@/lib/drone";
import { useChannel } from "@/lib/realtime";
import type { Stage } from "@/lib/swarm";
import { channels, parseSwarmMessage, type Drone, type PresencePlayer, type SwarmMessage } from "@/lib/types";
import { applyCommand } from "./flight";

/** No telemetry for this long: the bridge is gone, the real drone counts as not connected. */
export const BRIDGE_TIMEOUT_MS = 3000;

const NO_DRONES: SwarmDrone[] = [];

/**
 * connected: telemetry came in the last few seconds and a real drone is connected.
 * no_drone: the bridge sends telemetry, but its real drone is disconnected (off, cable out).
 * waiting: the channel is open, but no bridge sends telemetry. offline: no Realtime (no Supabase), the sim runs alone.
 */
export type BridgeStatus = "connected" | "no_drone" | "waiting" | "offline";

export type SwarmLink = {
  swarmId: string;
  /** The live drones: pass them to SwarmSim, the operator tab and the stop button. */
  swarm: SwarmDrone[];
  /** Sends on `swarm:{swarmId}`; false when there is no channel. */
  send: (msg: SwarmMessage) => boolean;
  /** Handles a message as if it came from the channel (the preview's mock bridge uses it). */
  receive: (msg: SwarmMessage) => void;
  bridge: BridgeStatus;
  /** Signal strength per real drone (`rssi` in drone_telemetry). Changes in place; read it, do not render from it. */
  signals: ReadonlyMap<string, number>;
  /** The channel is subscribed. */
  connected: boolean;
  /** Who is on `swarm:{swarmId}` (Presence): a host screen running a game on this swarm announces itself here. */
  presence: PresencePlayer[];
};

/**
 * Connects the swarm of the sim to Realtime channel `swarm:{swarmId}` (through
 * useChannel): commands of the real drone go to the bridge (it only logs them,
 * dry run), and what comes back is applied:
 * - `drone_telemetry`: status, battery and signal of a real drone. Its place in
 *   the sim stays its standby spot: it does not fly, it only connects.
 * - `drone_command`: a virtual drone flies it, as if the host sent it.
 * - `emergency_stop` from another screen: every drone lands here too.
 * Without a bridge or Supabase the sim simply runs on.
 */
export function useSwarmLink({
  swarmId,
  drones,
  onLog,
  swarm: givenSwarm,
  stage,
  watchOnly = false,
  paused = false,
}: {
  swarmId: string;
  /** The rows of the swarm, e.g. from useSwarmDrones. */
  drones: Drone[];
  /** Where the low battery lines go (drone_logs). */
  onLog?: (entry: DroneLogInput) => void;
  /**
   * Link a swarm that already exists (e.g. the room page's, made without `send`), instead of making one.
   * Its real drone then gets telemetry from the bridge, but its commands stay on this screen.
   */
  swarm?: SwarmDrone[];
  /** Where the drones fly (stageFor in lib/swarm.ts): their standby spots and speed. Default: the classroom. */
  stage?: Stage;
  /**
   * Only watch (the public /sim): listen on the channel, but never send. The real drone's commands stay on
   * this screen, so a viewer never adds commands for the bridge next to the host and the admin sim.
   */
  watchOnly?: boolean;
  /** Don't join the channel yet, e.g. while the host screen claims its game (useHostAccess): it may only send after that. */
  paused?: boolean;
}): SwarmLink {
  const swarmRef = useRef<SwarmDrone[]>([]);
  const lastTelemetry = useRef(0);
  const [signals] = useState(() => new Map<string, number>());
  const [bridge, setBridge] = useState<BridgeStatus>(SUPABASE_CONFIGURED ? "waiting" : "offline");

  const receive = useCallback(
    (msg: SwarmMessage) => {
      if (msg.swarmId !== swarmId) return;
      const swarm = swarmRef.current;
      if (msg.type === "emergency_stop") {
        for (const drone of swarm) drone.stop();
        return;
      }
      const drone = swarm.find((d) => d.id === msg.droneId);
      if (msg.type === "drone_command") {
        // Commands for the real drone are for the bridge, not for us.
        if (drone instanceof SimDrone) applyCommand(drone, msg.command);
        return;
      }
      if (!(drone instanceof RealDrone)) return;
      const spot = drone.position;
      drone.applyTelemetry(msg);
      drone.position = spot; // dry run: the real drone stays on its standby spot in the sim
      if (msg.rssi !== undefined) signals.set(drone.id, msg.rssi);
      lastTelemetry.current = Date.now();
    },
    [swarmId, signals],
  );

  const {
    send,
    connected,
    players: presence,
  } = useChannel<SwarmMessage>(SUPABASE_CONFIGURED && !paused ? channels.swarm(swarmId) : null, receive, {
    parse: parseSwarmMessage,
  });

  const ownSwarm = useMemo(() => {
    if (givenSwarm) return null;
    // A low battery: log it, and a drone that lands on an empty battery hands its point to a reserve.
    const list: SwarmDrone[] = [];
    const onEvent = (event: DroneEvent) => handleDroneEvent(list, event, { swarmId, log: onLog });
    list.push(...createSwarm(drones, { send: watchOnly ? undefined : send, onEvent, stage }));
    return list;
  }, [givenSwarm, drones, send, swarmId, onLog, stage, watchOnly]);
  const swarm = givenSwarm ?? ownSwarm ?? NO_DRONES;
  useEffect(() => {
    swarmRef.current = swarm;
    signals.clear();
  }, [swarm, signals]);

  // Once a second: is the bridge still there? Gone: the real drones are not connected anymore.
  useEffect(() => {
    const check = () => {
      const fresh = Date.now() - lastTelemetry.current < BRIDGE_TIMEOUT_MS;
      if (!fresh) {
        for (const drone of swarmRef.current) {
          if (drone instanceof RealDrone && drone.status !== "disconnected") drone.status = "disconnected";
        }
      }
      const droneUp = swarmRef.current.some((d) => d instanceof RealDrone && d.status !== "disconnected");
      setBridge(fresh ? (droneUp ? "connected" : "no_drone") : SUPABASE_CONFIGURED ? "waiting" : "offline");
    };
    const id = window.setInterval(check, 1000);
    return () => window.clearInterval(id);
  }, []);

  return { swarmId, swarm, send, receive, bridge, signals, connected, presence };
}
