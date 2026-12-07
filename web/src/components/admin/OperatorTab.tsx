"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { LOW_BATTERY, type DroneLogInput, type SwarmDrone } from "@/lib/drone";
import type { Drone, DroneLog, EmergencyStopMessage } from "@/lib/types";
import type { BridgeStatus } from "@/components/sim/useSwarmLink";
import { AdminStatusBadge, type AdminStatusTone } from "./AdminStatusBadge";
import { DroneLogList } from "./DroneLogList";
import { DroneTile, type DroneTileData } from "./DroneTile";
import { EmergencyStopBar, EmergencyStopButton, useEmergencyStop } from "./EmergencyStop";
import { adminFonts } from "./fonts";
import { mergeLogs, useDroneLogs, type DroneLogsStatus } from "./useDroneLogs";

/** How often the tiles read the drones: often enough to follow, never every frame. */
const REFRESH_MS = 500;

export type OperatorTabProps = {
  swarmId: string;
  /** The rows of the swarm (name, type, radio address). */
  drones: Drone[];
  /**
   * The same drones as live objects (`createSwarm` in lib/drone.ts), the ones the sim flies: pass the
   * same array to `SwarmSim`. The tab reads them twice a second, so no React state per frame.
   */
  swarm: SwarmDrone[];
  /** Signal strength per real drone (`SwarmLink.signals` from useSwarmLink), read with the tiles. */
  signals?: ReadonlyMap<string, number>;
  /** Is a bridge sending telemetry (`SwarmLink.bridge`)? Leave out when there is no channel. */
  bridge?: BridgeStatus;
  /** Log lines that are not in the database (e.g. the mock demo), shown with the drone_logs rows. */
  logs?: DroneLog[];
  /** `host` sizes everything for a projector, `admin` for a work screen. */
  variant?: "host" | "admin";
  /**
   * `light`: the HTML around the 3D view (toolbar, panels) follows the light admin pages. Default `dark`,
   * the console look of the host screen. The 3D room and the drones look the same in both.
   */
  skin?: "dark" | "light";
  /**
   * The `emergency_stop` message after the stop button: send it with `useChannel` on `swarm:{swarmId}`
   * (bridge) and `game:{code}` (game.ts ends the round). The sim's drones already land by themselves.
   */
  onEmergencyStop?: (msg: EmergencyStopMessage) => void;
  /** Where the stop's log lines go. Default: the drone_logs table, when Supabase is set up. */
  onLog?: (entry: DroneLogInput) => void;
  /** The space bar stops too. Default: on the host screen. Only one stop per screen should listen. */
  hotkey?: boolean;
  /** Extra controls at the right of the header, e.g. a Close button when the tab opens as a panel. */
  actions?: ReactNode;
  className?: string;
};

/** The reserve that took over each crashed drone, from the `takeover` log lines (lib/drone.ts). */
function reservesFromLogs(logs: DroneLog[], names: Map<string, string>) {
  const reserves = new Map<string, string>();
  // Oldest first, so the latest takeover wins.
  for (const log of [...logs].reverse()) {
    const from = log.data?.from;
    if (log.type === "takeover" && typeof from === "string" && log.drone_id) {
      reserves.set(from, names.get(log.drone_id) ?? "a drone");
    }
  }
  return reserves;
}

const NO_SIGNALS: ReadonlyMap<string, number> = new Map();

function readTiles(
  swarm: SwarmDrone[],
  drones: Drone[],
  reserves: Map<string, string>,
  signals: ReadonlyMap<string, number>,
): DroneTileData[] {
  const rows = new Map(drones.map((d) => [d.id, d]));
  return swarm.map((drone) => ({
    id: drone.id,
    name: drone.name,
    type: drone.type,
    address: rows.get(drone.id)?.uri ?? null,
    status: drone.status,
    battery: Math.round(drone.battery * 100) / 100,
    height: Math.round(Math.max(0, drone.position[1]) * 10) / 10,
    signal: signals.get(drone.id) ?? null,
    stopped: drone.stopped,
    reserveName: reserves.get(drone.id) ?? null,
  }));
}

/** Keeps the old object of a tile when nothing changed, so memo(DroneTile) skips it. */
function reuse(previous: DroneTileData[], fresh: DroneTileData[]) {
  const before = new Map(previous.map((t) => [t.id, t]));
  let changed = previous.length !== fresh.length;
  const tiles = fresh.map((tile, i) => {
    const old = before.get(tile.id);
    const same = old && (Object.keys(tile) as (keyof DroneTileData)[]).every((k) => old[k] === tile[k]);
    if (!same || previous[i] !== old) changed = true;
    return same ? old : tile;
  });
  return changed ? tiles : previous;
}

/**
 * The drones are plain objects that the sim changes every frame without React:
 * twice a second the tab reads them again. A tile only renders when its values changed.
 */
function useTiles(
  swarm: SwarmDrone[],
  drones: Drone[],
  reserves: Map<string, string>,
  signals: ReadonlyMap<string, number>,
) {
  const [tiles, setTiles] = useState(() => readTiles(swarm, drones, reserves, signals));
  useEffect(() => {
    const refresh = () => setTiles((previous) => reuse(previous, readTiles(swarm, drones, reserves, signals)));
    const first = window.setTimeout(refresh, 0);
    const id = window.setInterval(refresh, REFRESH_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [swarm, drones, reserves, signals]);
  return tiles;
}

const BRIDGE_STATUS: Record<BridgeStatus, { tone: AdminStatusTone; label: string }> = {
  connected: { tone: "success", label: "Bridge connected" },
  no_drone: { tone: "warning", label: "Drone offline" },
  waiting: { tone: "warning", label: "No bridge" },
  offline: { tone: "neutral", label: "Sim only" },
};

const LOGS_STATUS: Record<DroneLogsStatus, { tone: AdminStatusTone; label: string }> = {
  live: { tone: "success", label: "Live" },
  connecting: { tone: "neutral", label: "Connecting" },
  offline: { tone: "warning", label: "Offline" },
};

/**
 * The operator tab: how the swarm is doing (status, battery, signal) and the
 * live drone_logs. The real drone stands apart as LIVE. A component for the
 * host screen (`/host/[code]`) and the admin; it keeps the admin theme, like
 * the sim next to it, and fills the box its parent gives it.
 */
export function OperatorTab({
  swarmId,
  drones,
  swarm,
  signals = NO_SIGNALS,
  bridge,
  logs: extraLogs,
  variant = "admin",
  skin = "dark",
  onEmergencyStop,
  onLog,
  hotkey,
  actions,
  className,
}: OperatorTabProps) {
  const large = variant === "host";
  const listen = hotkey ?? large;
  const stop = useEmergencyStop({ swarmId, swarm, onEmergencyStop, onLog, hotkey: listen });
  const { logs: dbLogs, status: logsStatus } = useDroneLogs(swarmId);
  const logs = useMemo(() => mergeLogs(dbLogs, extraLogs ?? []), [dbLogs, extraLogs]);

  const names = useMemo(() => new Map(swarm.map((d) => [d.id, d.name])), [swarm]);
  const reserves = useMemo(() => reservesFromLogs(logs, names), [logs, names]);
  const tiles = useTiles(swarm, drones, reserves, signals);
  const real = tiles.filter((t) => t.type === "real");
  const virtual = tiles.filter((t) => t.type === "virtual");

  const counts = {
    ready: tiles.filter((t) => t.status === "standby" && !t.stopped && t.battery >= LOW_BATTERY).length,
    flying: tiles.filter((t) => t.status === "flying").length,
    low: tiles.filter((t) => t.status !== "crashed" && t.status !== "disconnected" && t.battery < LOW_BATTERY).length,
    crashed: tiles.filter((t) => t.status === "crashed").length,
  };

  const grid = cn(
    "grid gap-3",
    large
      ? "grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))]"
      : "grid-cols-[repeat(auto-fill,minmax(min(100%,13.75rem),1fr))]",
  );
  const logsBadge = LOGS_STATUS[logsStatus];

  return (
    <section
      data-theme="admin"
      data-skin={skin === "light" ? "light" : undefined}
      aria-label="Operator"
      className={cn(adminFonts, "@container flex h-full min-h-0 w-full flex-col overflow-hidden bg-surface text-ink", className)}
    >
      <header className="flex shrink-0 flex-col gap-1 border-b border-line bg-surface-raised px-4 py-2">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className={large ? "text-heading-2" : "text-[15px] leading-5 font-semibold"}>Operator</h2>
            {stop.active && (
              <AdminStatusBadge tone="danger" large={large}>
                Stopped
              </AdminStatusBadge>
            )}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
        <dl className={cn("flex flex-wrap gap-x-5 gap-y-1", large ? "text-body-lg" : "text-ui-sm")}>
          <Count label="Ready" value={counts.ready} />
          <Count label="Flying" value={counts.flying} />
          <Count label="Battery low" value={counts.low} tone={counts.low > 0 ? "text-warning" : undefined} />
          <Count label="Crashed" value={counts.crashed} tone={counts.crashed > 0 ? "text-danger" : undefined} />
        </dl>
      </header>

      {/* The stop always stays in view: it does not scroll with the drones. */}
      <div className="flex shrink-0 items-center gap-4 border-b border-line px-4 py-3">
        {stop.active ? (
          <EmergencyStopBar landing={stop.landing} total={swarm.length} onResume={stop.resume} large={large} className="flex-1" />
        ) : (
          <p className={cn("min-w-0 flex-1 text-ink-muted", large ? "text-body-lg" : "text-ui")}>
            One tap lands every drone, the virtual ones and the real one.{listen && " Or press Space."}
          </p>
        )}
        <EmergencyStopButton onStop={stop.stop} hotkey={listen} />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {/* Narrow: real drone, logs, virtual drones. Wide: the drones on the left, the logs next to them. */}
        <div className="grid gap-5 p-4 @4xl:grid-cols-[minmax(0,1fr)_minmax(18rem,26rem)] @4xl:grid-rows-[auto_1fr] @4xl:p-5">
          {real.length > 0 && (
            <Group
              title={real.length === 1 ? "Real drone" : `Real drones · ${real.length}`}
              large={large}
              aside={
                bridge && (
                  <AdminStatusBadge tone={BRIDGE_STATUS[bridge].tone} large={large}>
                    {BRIDGE_STATUS[bridge].label}
                  </AdminStatusBadge>
                )
              }
            >
              <ul className={grid}>
                {real.map((tile) => (
                  <DroneTile key={tile.id} drone={tile} large={large} />
                ))}
              </ul>
            </Group>
          )}

          <Group
            title="Logs"
            large={large}
            className="@4xl:sticky @4xl:top-0 @4xl:col-start-2 @4xl:row-span-2 @4xl:row-start-1 @4xl:self-start"
            aside={
              <AdminStatusBadge tone={logsBadge.tone} large={large}>
                {logsBadge.label}
              </AdminStatusBadge>
            }
          >
            <div className="max-h-96 overflow-y-auto rounded-md border border-line bg-surface-raised px-3 py-1 @4xl:max-h-none">
              {logsStatus === "offline" && (
                <p className={cn("border-b border-line-subtle py-2 text-ink-muted", large ? "text-body" : "text-ui-sm")}>
                  No connection to the database: only the events of this screen show up.
                </p>
              )}
              <DroneLogList logs={logs} large={large} />
            </div>
          </Group>

          <Group title={`Virtual drones · ${virtual.length}`} large={large} className="@4xl:col-start-1">
            {virtual.length === 0 ? (
              <p className="text-ui text-ink-muted">This swarm has no virtual drones.</p>
            ) : (
              <ul className={grid}>
                {virtual.map((tile) => (
                  <DroneTile key={tile.id} drone={tile} large={large} />
                ))}
              </ul>
            )}
          </Group>
        </div>
      </div>
    </section>
  );
}

function Count({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className={cn("flex items-baseline gap-2", tone)}>
      <dt className={tone ? undefined : "text-ink-muted"}>{label}</dt>
      <dd className="font-mono font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function Group({
  title,
  large,
  aside,
  className,
  children,
}: {
  title: string;
  large: boolean;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-3", className)}>
      <div className="flex min-h-6 items-center justify-between gap-2">
        <h3 className={cn("text-ink-muted uppercase", large ? "text-label" : "text-caption")}>{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}
