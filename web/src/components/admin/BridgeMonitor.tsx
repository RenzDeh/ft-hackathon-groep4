"use client";

import { usePathname } from "next/navigation";
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { BRIDGE_TIMEOUT_MS, type BridgeStatus } from "@/components/sim/useSwarmLink";
import { useChannel } from "@/lib/realtime";
import { channels, parseSwarmMessage, type DroneStatus, type SwarmMessage } from "@/lib/types";
import { SUPABASE_CONFIGURED } from "./useDroneLogs";
import { useSwarms } from "./useSwarms";

/*
 * Bridge status for the whole admin, read-only: listens to `swarm:{id}` of
 * every swarm with a bridge and keeps only what `drone_telemetry` says. It
 * never makes up values: no telemetry means "No bridge connected".
 *
 * Realtime gives back the same channel for the same topic, so two listeners
 * on one swarm would break each other. A page that already holds the channel
 * (the sim, through useSwarmLink) claims the swarm with useClaimBridge: the
 * monitor then skips it and shows the status that page reports.
 */

export type DroneReading = {
  droneId: string;
  status: DroneStatus;
  /** As sent: volts (> 1) or a fraction 0..1. */
  battery: number;
  rssi: number | null;
  at: number;
};

export type SwarmBridge = {
  status: BridgeStatus;
  /** Time of the last telemetry, ms since epoch. */
  lastSeen: number | null;
  readings: DroneReading[];
};

type MonitorValue = {
  /** False without Supabase: there is no Realtime to hear a bridge on. */
  realtime: boolean;
  bridge: (swarmId: string) => SwarmBridge;
  /** Any bridge sent telemetry in the last few seconds. */
  anyConnected: boolean;
  claim: (swarmId: string, status: BridgeStatus) => () => void;
  now: number;
};

const EMPTY: SwarmBridge = { status: SUPABASE_CONFIGURED ? "waiting" : "offline", lastSeen: null, readings: [] };

const MonitorContext = createContext<MonitorValue | null>(null);

/** Outside the provider (a segment rendered on its own while prerendering): nothing heard yet. */
const OUTSIDE: MonitorValue = {
  realtime: SUPABASE_CONFIGURED,
  bridge: () => EMPTY,
  anyConnected: false,
  claim: () => () => {},
  now: 0,
};

export function useBridgeMonitor(): MonitorValue {
  return use(MonitorContext) ?? OUTSIDE;
}

/** A page that holds `swarm:{swarmId}` itself reports its bridge status here. */
export function useClaimBridge(swarmId: string, status: BridgeStatus) {
  const monitor = use(MonitorContext);
  const claim = monitor?.claim;
  useEffect(() => claim?.(swarmId, status), [claim, swarmId, status]);
}

/** Battery of a reading as a fraction 0..1, the same way lib/drone.ts reads telemetry. */
export function batteryFraction(battery: number) {
  return battery > 1 ? Math.min(1, Math.max(0, (battery - 3.0) / 1.2)) : battery;
}

export function BridgeMonitor({ children }: { children: ReactNode }) {
  const swarms = useSwarms();
  const [readings, setReadings] = useState<Map<string, Map<string, DroneReading>>>(() => new Map());
  const [claims, setClaims] = useState<Map<string, BridgeStatus>>(() => new Map());
  const [now, setNow] = useState(() => Date.now());

  // Once a second: ages and timeouts move on.
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const record = useCallback((msg: SwarmMessage) => {
    if (msg.type !== "drone_telemetry") return;
    setReadings((current) => {
      const next = new Map(current);
      const swarm = new Map(next.get(msg.swarmId));
      swarm.set(msg.droneId, {
        droneId: msg.droneId,
        status: msg.status,
        battery: msg.battery,
        rssi: msg.rssi ?? null,
        at: Date.now(),
      });
      next.set(msg.swarmId, swarm);
      return next;
    });
  }, []);

  const claim = useCallback((swarmId: string, status: BridgeStatus) => {
    setClaims((current) => new Map(current).set(swarmId, status));
    return () =>
      setClaims((current) => {
        const next = new Map(current);
        next.delete(swarmId);
        return next;
      });
  }, []);

  // The sim page holds its swarm channels itself (useSwarmLink): listen to nothing there, so the
  // monitor lets go of a channel in the same commit as the sim takes it.
  const pathname = usePathname();
  const simOpen = pathname.startsWith("/admin/sim");
  const watched =
    SUPABASE_CONFIGURED && !simOpen && swarms.status === "ready"
      ? swarms.swarms.filter((s) => s.bridge_id !== null && !claims.has(s.id)).map((s) => s.id)
      : [];

  const value = useMemo<MonitorValue>(() => {
    const bridge = (swarmId: string): SwarmBridge => {
      const list = [...(readings.get(swarmId)?.values() ?? [])];
      const lastSeen = list.length > 0 ? Math.max(...list.map((r) => r.at)) : null;
      const claimed = claims.get(swarmId);
      if (claimed) return { status: claimed, lastSeen, readings: list };
      if (!SUPABASE_CONFIGURED) return EMPTY;
      const fresh = lastSeen !== null && now - lastSeen < BRIDGE_TIMEOUT_MS;
      if (!fresh) return { status: "waiting", lastSeen, readings: list };
      // The bridge is there, but only counts as connected when one of its drones is.
      const droneUp = list.some((r) => now - r.at < BRIDGE_TIMEOUT_MS && r.status !== "disconnected");
      return { status: droneUp ? "connected" : "no_drone", lastSeen, readings: list };
    };
    const ids = new Set([...readings.keys(), ...claims.keys()]);
    const anyConnected = [...ids].some((id) => bridge(id).status === "connected");
    return { realtime: SUPABASE_CONFIGURED, bridge, anyConnected, claim, now };
  }, [readings, claims, claim, now]);

  return (
    <MonitorContext value={value}>
      {watched.map((id) => (
        <Listener key={id} swarmId={id} onMessage={record} />
      ))}
      {children}
    </MonitorContext>
  );
}

function Listener({ swarmId, onMessage }: { swarmId: string; onMessage: (msg: SwarmMessage) => void }) {
  useChannel<SwarmMessage>(channels.swarm(swarmId), onMessage, { parse: parseSwarmMessage });
  return null;
}

/** "3 s ago", "2 min ago". */
export function ago(at: number | null, now: number) {
  if (at === null) return "never";
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  if (seconds < 60) return `${seconds} s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.round(minutes / 60)} h ago`;
}

export const BRIDGE_LABEL: Record<BridgeStatus, { tone: "live" | "neutral" | "warning"; label: string }> = {
  connected: { tone: "live", label: "Connected" },
  no_drone: { tone: "warning", label: "Bridge on, drone offline" },
  waiting: { tone: "neutral", label: "No bridge connected" },
  offline: { tone: "neutral", label: "Realtime not configured" },
};
