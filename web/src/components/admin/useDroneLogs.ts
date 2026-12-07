"use client";

import { useEffect, useId, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { ensureSession, supabase } from "@/lib/supabase";
import { droneLogSchema, type DroneLog } from "@/lib/types";
import { SUPABASE_CONFIGURED } from "@/lib/supabase";

/** How many log lines the operator tab keeps. */
export const MAX_LOGS = 50;

/** Without these the app runs on mock data (see web/.env.example). Kept here too for the admin's imports. */
export { SUPABASE_CONFIGURED };

/** live: subscribed to new rows; connecting: not yet; offline: no Supabase or the subscription failed. */
export type DroneLogsStatus = "connecting" | "live" | "offline";

export type DroneLogsOptions = {
  /** How many lines to keep. Default MAX_LOGS. */
  limit?: number;
  /** Only these levels (e.g. the warnings and errors of the overview). Default: all. */
  levels?: DroneLog["level"][];
  /** Read the lines of every swarm; swarmId is then ignored. */
  allSwarms?: boolean;
};

function parseLogs(rows: unknown[]): DroneLog[] {
  return rows.flatMap((row) => {
    const result = droneLogSchema.safeParse(row);
    return result.success ? [result.data] : [];
  });
}

function sortLogs(byId: Map<string, DroneLog>, limit: number) {
  return [...byId.values()]
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id)
    .slice(0, limit);
}

/** Newest first, every id once. */
export function mergeLogs(...lists: DroneLog[][]): DroneLog[] {
  const byId = new Map<string, DroneLog>();
  for (const log of lists.flat()) byId.set(`${log.id}`, log);
  return sortLogs(byId, MAX_LOGS);
}

function mergeLimited(limit: number, ...lists: DroneLog[][]): DroneLog[] {
  const byId = new Map<string, DroneLog>();
  for (const log of lists.flat()) byId.set(`${log.id}`, log);
  return sortLogs(byId, limit);
}

/**
 * The drone_logs of a swarm (or of every swarm with `allSwarms`): the last
 * lines from the table, then every new row live through Realtime
 * `postgres_changes` (the table is in the supabase_realtime publication, see
 * 0001_init.sql). Live telemetry does not come through here: that is broadcast
 * on `swarm:{swarmId}`.
 *
 * Note: useChannel in lib/realtime.ts only does broadcast and presence, so
 * this hook listens to postgres_changes itself.
 */
export function useDroneLogs(swarmId: string | null, options: DroneLogsOptions = {}) {
  const { limit = MAX_LOGS, allSwarms = false } = options;
  const levelsKey = options.levels ? [...options.levels].sort().join(",") : "";
  const scope = allSwarms ? "*" : swarmId;
  const enabled = SUPABASE_CONFIGURED && scope !== null;
  const key = `${scope}|${levelsKey}|${limit}`;

  const [logs, setLogs] = useState<DroneLog[]>([]);
  const [subscribed, setSubscribed] = useState<{ key: string; ok: boolean } | null>(null);
  const [error, setError] = useState<{ key: string; message: string } | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null);
  // Realtime returns the existing channel for the same topic: every hook gets its own.
  const instance = useId();

  useEffect(() => {
    if (!enabled || scope === null) return;
    const db = supabase();
    const levels = levelsKey ? (levelsKey.split(",") as DroneLog["level"][]) : null;
    const wanted = (log: DroneLog) => !levels || levels.includes(log.level);
    let active = true;

    let query = db.from("drone_logs").select("*");
    if (scope !== "*") query = query.eq("swarm_id", scope);
    if (levels) query = query.in("level", levels);
    query
      .order("created_at", { ascending: false })
      .limit(limit)
      .then(({ data, error: selectError }) => {
        if (!active) return;
        setLoaded(key);
        if (selectError) {
          console.warn("drone_logs select failed", selectError.message);
          setError({ key, message: selectError.message });
          return;
        }
        setLogs((current) => mergeLimited(limit, current, parseLogs(data ?? [])));
      });

    // A private channel (supabase/migrations/0004_lockdown.sql), so it joins with the signed-in user's token.
    let channel: RealtimeChannel | null = null;
    ensureSession()
      .then(() => {
        if (!active) return;
        channel = db
          .channel(`drone_logs:${key}:${instance}`, { config: { private: true } })
          .on(
            "postgres_changes",
            {
              event: "INSERT",
              schema: "public",
              table: "drone_logs",
              ...(scope !== "*" ? { filter: `swarm_id=eq.${scope}` } : {}),
            },
            ({ new: row }) => {
              const [log] = parseLogs([row]);
              if (log && wanted(log)) setLogs((current) => mergeLimited(limit, [log], current));
            },
          )
          .subscribe((status) => {
            if (!active) return;
            if (status === "SUBSCRIBED") setSubscribed({ key, ok: true });
            else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") setSubscribed({ key, ok: false });
          });
      })
      .catch(() => active && setSubscribed({ key, ok: false }));

    return () => {
      active = false;
      setLogs([]);
      setSubscribed(null);
      setError(null);
      setLoaded(null);
      if (channel) db.removeChannel(channel);
    };
  }, [enabled, scope, levelsKey, limit, key, instance]);

  let status: DroneLogsStatus = "offline";
  if (enabled) status = subscribed?.key !== key ? "connecting" : subscribed.ok ? "live" : "offline";
  return {
    logs: enabled ? logs : [],
    status,
    /** The first read of the table is done (or failed). Always true without Supabase. */
    loaded: !enabled || loaded === key,
    error: enabled && error?.key === key ? error.message : null,
  };
}
