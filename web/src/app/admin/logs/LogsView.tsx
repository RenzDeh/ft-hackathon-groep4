"use client";

import { useMemo, useState } from "react";
import { Field, Select } from "@/components/admin/AdminField";
import { AdminPage, Card, StatusText } from "@/components/admin/AdminPage";
import { AdminStatusBadge } from "@/components/admin/AdminStatusBadge";
import { EmptyState, ErrorState, LoadingState, Notice } from "@/components/admin/AdminStates";
import { DroneLogList } from "@/components/admin/DroneLogList";
import { SUPABASE_CONFIGURED, useDroneLogs, type DroneLogsStatus } from "@/components/admin/useDroneLogs";
import { useSwarms } from "@/components/admin/useSwarms";
import { cn } from "@/components/ui/cn";
import { mockDroneLogs } from "@/lib/mocks";
import type { DroneLog } from "@/lib/types";

const ALL = "all";
const LEVELS: { value: DroneLog["level"] | typeof ALL; label: string }[] = [
  { value: ALL, label: "All" },
  { value: "info", label: "Info" },
  { value: "warn", label: "Warning" },
  { value: "error", label: "Error" },
];

const STREAM: Record<DroneLogsStatus, { tone: "live" | "neutral" | "warning"; label: string }> = {
  live: { tone: "live", label: "Live" },
  connecting: { tone: "neutral", label: "Connecting" },
  offline: { tone: "warning", label: "Offline" },
};

export function LogsView() {
  const swarms = useSwarms();
  const list = useMemo(() => (swarms.status === "ready" ? swarms.swarms : []), [swarms]);
  const [swarmChoice, setSwarmChoice] = useState<string>(ALL);
  const [level, setLevel] = useState<DroneLog["level"] | typeof ALL>(ALL);
  const [droneChoice, setDroneChoice] = useState<string>(ALL);

  const swarm = list.find((s) => s.id === swarmChoice) ?? null;
  const logs = useDroneLogs(swarm?.id ?? null, { allSwarms: swarm === null, limit: 200 });

  const names = useMemo(() => new Map(list.flatMap((s) => s.drones.map((d) => [d.id, d.name] as const))), [list]);
  const swarmNames = useMemo(() => new Map(list.map((s) => [s.id, s.name])), [list]);

  const source = SUPABASE_CONFIGURED ? logs.logs : mockDroneLogs;
  const shown = source.filter(
    (log) =>
      (swarm === null || log.swarm_id === swarm.id) &&
      (level === ALL || log.level === level) &&
      (droneChoice === ALL || log.drone_id === droneChoice),
  );
  const counts = {
    info: source.filter((l) => l.level === "info").length,
    warn: source.filter((l) => l.level === "warn").length,
    error: source.filter((l) => l.level === "error").length,
  };
  const filtered = level !== ALL || droneChoice !== ALL || swarm !== null;
  const stream = STREAM[logs.status];

  return (
    <AdminPage
      title="Logs"
      meta={
        SUPABASE_CONFIGURED ? (
          <StatusText tone={stream.tone}>{stream.label}</StatusText>
        ) : (
          <AdminStatusBadge tone="warning">Mock data</AdminStatusBadge>
        )
      }
    >
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <Field label="Swarm" className="w-full sm:w-56">
          {(field) => (
            <Select
              {...field}
              value={swarmChoice}
              onChange={(e) => {
                setSwarmChoice(e.target.value);
                setDroneChoice(ALL);
              }}
              disabled={swarms.status !== "ready"}
            >
              <option value={ALL}>All swarms</option>
              {list.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <Field label="Drone" className="w-full sm:w-48">
          {(field) => (
            <Select {...field} value={droneChoice} onChange={(e) => setDroneChoice(e.target.value)} disabled={!swarm}>
              <option value={ALL}>{swarm ? "All drones" : "Choose a swarm first"}</option>
              {swarm?.drones.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <fieldset className="flex flex-col gap-1.5">
          <legend className="pb-1.5 text-ui-sm font-medium">Level</legend>
          <div className="flex h-11 rounded-sm border border-line bg-surface-sunken p-0.5 pointer-fine:h-9">
            {LEVELS.map((option) => {
              const count = option.value === ALL ? source.length : counts[option.value];
              const checked = level === option.value;
              return (
                <label
                  key={option.value}
                  className={cn(
                    "flex cursor-pointer items-center gap-1.5 rounded-xs px-3 text-ui-sm transition-colors duration-150 ease-standard has-focus-visible:outline-2 has-focus-visible:outline-focus motion-reduce:transition-none",
                    checked ? "bg-surface-hover text-ink" : "text-ink-muted hover:text-ink",
                  )}
                >
                  <input
                    type="radio"
                    name="level"
                    value={option.value}
                    checked={checked}
                    onChange={() => setLevel(option.value)}
                    className="sr-only"
                  />
                  {option.label}
                  <span className="font-mono text-mono-sm text-ink-muted tabular-nums">{count}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
      </div>

      {SUPABASE_CONFIGURED && logs.status === "offline" && !logs.error && (
        <Notice tone="warning" title="Live updates are off">
          The Realtime subscription failed. The list shows what was in the table when the page opened.
        </Notice>
      )}

      <Card
        title="Events"
        description={`${shown.length} shown${source.length >= 200 ? " · latest 200" : ""}`}
        bodyClassName="px-4 py-1"
      >
        {logs.error ? (
          <ErrorState className="my-3" title="Could not load the logs" message={logs.error} />
        ) : !logs.loaded ? (
          <LoadingState label="Loading logs…" rows={6} className="px-0" />
        ) : shown.length === 0 ? (
          <EmptyState title={filtered ? "No log lines match these filters" : "No log lines yet"}>
            {filtered
              ? "Try another level, drone or swarm."
              : "Connections, low battery, crashes, takeovers and emergency stops are logged here."}
          </EmptyState>
        ) : (
          <DroneLogList logs={shown} names={names} swarmNames={swarm ? undefined : swarmNames} live={!filtered} />
        )}
      </Card>
    </AdminPage>
  );
}
