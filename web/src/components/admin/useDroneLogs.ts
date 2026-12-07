"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { droneLogSchema, type DroneLog } from "@/lib/types";

/** How many log lines the operator tab keeps. */
export const MAX_LOGS = 50;

/** Without these the app runs on mock data (see web/.env.example). */
export const SUPABASE_CONFIGURED = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

/** live: subscribed to new rows; connecting: not yet; offline: no Supabase or the subscription failed. */
export type DroneLogsStatus = "connecting" | "live" | "offline";

function parseLogs(rows: unknown[]): DroneLog[] {
  return rows.flatMap((row) => {
    const result = droneLogSchema.safeParse(row);
    return result.success ? [result.data] : [];
  });
}

/** Newest first, every id once. */
export function mergeLogs(...lists: DroneLog[][]): DroneLog[] {
  const byId = new Map<string, DroneLog>();
  for (const log of lists.flat()) byId.set(`${log.id}`, log);
  return [...byId.values()]
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id)
    .slice(0, MAX_LOGS);
}

/**
 * The drone_logs of a swarm: the last lines from the table, then every new
 * row live through Realtime `postgres_changes` (the table is in the
 * supabase_realtime publication, see 0001_init.sql). Live telemetry does not
 * come through here: that is broadcast on `swarm:{swarmId}`.
 *
 * Note: useChannel in lib/realtime.ts only does broadcast and presence, so
 * this hook listens to postgres_changes itself.
 */
export function useDroneLogs(swarmId: string | null) {
  const enabled = SUPABASE_CONFIGURED && swarmId !== null;
  const [logs, setLogs] = useState<DroneLog[]>([]);
  const [subscribed, setSubscribed] = useState<{ swarmId: string; ok: boolean } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const db = supabase();
    let active = true;

    db.from("drone_logs")
      .select("*")
      .eq("swarm_id", swarmId)
      .order("created_at", { ascending: false })
      .limit(MAX_LOGS)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) console.warn("drone_logs select failed", error.message);
        setLogs((current) => mergeLogs(current, parseLogs(data ?? [])));
      });

    const channel = db
      .channel(`drone_logs:${swarmId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "drone_logs", filter: `swarm_id=eq.${swarmId}` },
        ({ new: row }) => {
          const [log] = parseLogs([row]);
          if (log) setLogs((current) => mergeLogs([log], current));
        },
      )
      .subscribe((status) => {
        if (!active) return;
        if (status === "SUBSCRIBED") setSubscribed({ swarmId, ok: true });
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") setSubscribed({ swarmId, ok: false });
      });

    return () => {
      active = false;
      setLogs([]);
      setSubscribed(null);
      db.removeChannel(channel);
    };
  }, [enabled, swarmId]);

  let status: DroneLogsStatus = "offline";
  if (enabled) status = subscribed?.swarmId !== swarmId ? "connecting" : subscribed.ok ? "live" : "offline";
  return { logs: enabled ? logs : [], status };
}
