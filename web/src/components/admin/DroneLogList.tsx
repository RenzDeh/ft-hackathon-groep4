import { cn } from "@/components/ui/cn";
import type { DroneLog } from "@/lib/types";
import { AdminStatusBadge, type AdminStatusTone } from "./AdminStatusBadge";
import type { DroneLogsStatus } from "./useDroneLogs";

export const LOG_LEVEL: Record<DroneLog["level"], { tone: AdminStatusTone; label: string }> = {
  info: { tone: "neutral", label: "Info" },
  warn: { tone: "warning", label: "Warning" },
  error: { tone: "danger", label: "Error" },
};

/** The Realtime state of a log list, in words. */
export const LOG_STREAM: Record<DroneLogsStatus, { tone: "live" | "neutral" | "warning"; label: string }> = {
  live: { tone: "live", label: "Live" },
  connecting: { tone: "neutral", label: "Connecting" },
  offline: { tone: "warning", label: "Offline" },
};

const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const full = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "medium" });

/** `low_battery` -> `low battery`: the type of a log line as words. */
const typeLabel = (type: string) => type.replaceAll("_", " ");

/**
 * The drone_logs, newest on top: time, level in words, type, drone and message.
 * A screen reader hears new lines (role="log").
 */
export function DroneLogList({
  logs,
  large = false,
  empty = "No events yet.",
  names,
  swarmNames,
  live = true,
  className,
}: {
  logs: DroneLog[];
  /** Projector size (host screen). */
  large?: boolean;
  empty?: string;
  /** Drone id -> name: shows which drone a line is about. */
  names?: ReadonlyMap<string, string>;
  /** Swarm id -> name: shows the swarm of each line (lists over several swarms). */
  swarmNames?: ReadonlyMap<string, string>;
  /** Announce new lines to screen readers. Off for long, filtered lists. */
  live?: boolean;
  className?: string;
}) {
  const small = large ? "text-body" : "text-mono-sm";
  return (
    <ol
      role="log"
      aria-live={live ? "polite" : "off"}
      aria-label="Drone logs"
      className={cn("flex flex-col", large ? "text-body-lg" : "text-ui", className)}
    >
      {logs.length === 0 && <li className="py-3 text-ink-muted">{empty}</li>}
      {logs.map((log) => {
        const level = LOG_LEVEL[log.level];
        const drone = log.drone_id ? names?.get(log.drone_id) : undefined;
        const swarm = swarmNames?.get(log.swarm_id);
        const created = new Date(log.created_at);
        return (
          <li
            key={log.id}
            className="grid grid-cols-[auto_1fr] items-start gap-x-3 gap-y-1 border-t border-line-subtle py-2 first:border-t-0"
          >
            <time
              dateTime={log.created_at}
              title={full.format(created)}
              className={cn("pt-1 font-mono text-ink-muted tabular-nums", small)}
            >
              {time.format(created)}
            </time>
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <AdminStatusBadge tone={level.tone} large={large}>
                  {level.label}
                </AdminStatusBadge>
                <span className={cn("font-mono text-ink-muted uppercase", small)}>{typeLabel(log.type)}</span>
                {drone && <span className={cn("font-medium text-ink", small)}>{drone}</span>}
                {swarm && <span className={cn("text-accent-ink", small)}>{swarm}</span>}
              </div>
              {log.message && <p className="min-w-0 wrap-break-word">{log.message}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
