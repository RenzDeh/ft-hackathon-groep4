import { cn } from "@/components/ui/cn";
import type { DroneLog } from "@/lib/types";
import { AdminStatusBadge, type AdminStatusTone } from "./AdminStatusBadge";

const LEVEL: Record<DroneLog["level"], { tone: AdminStatusTone; label: string }> = {
  info: { tone: "neutral", label: "Info" },
  warn: { tone: "warning", label: "Warning" },
  error: { tone: "danger", label: "Error" },
};

const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

/** `low_battery` -> `low battery`: the type of a log line as words. */
const typeLabel = (type: string) => type.replaceAll("_", " ");

/**
 * The drone_logs, newest on top: time, level in words, type and message.
 * A screen reader hears new lines (role="log").
 */
export function DroneLogList({
  logs,
  large = false,
  empty = "No events yet.",
  className,
}: {
  logs: DroneLog[];
  /** Projector size (host screen). */
  large?: boolean;
  empty?: string;
  className?: string;
}) {
  return (
    <ol
      role="log"
      aria-live="polite"
      aria-label="Drone logs"
      className={cn("flex flex-col", large ? "text-body-lg" : "text-label", className)}
    >
      {logs.length === 0 && <li className="py-3 text-ink-muted">{empty}</li>}
      {logs.map((log) => {
        const level = LEVEL[log.level];
        return (
          <li
            key={log.id}
            className="grid grid-cols-[auto_1fr] items-start gap-x-3 gap-y-1 border-t border-line py-2 first:border-t-0"
          >
            <time
              dateTime={log.created_at}
              className={cn("pt-1 font-mono text-ink-muted tabular-nums", large ? "text-body" : "text-code")}
            >
              {time.format(new Date(log.created_at))}
            </time>
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <AdminStatusBadge tone={level.tone} large={large}>
                  {level.label}
                </AdminStatusBadge>
                <span className={cn("font-mono text-ink-muted uppercase", large ? "text-body" : "text-code")}>
                  {typeLabel(log.type)}
                </span>
              </div>
              {log.message && <p className="min-w-0 break-words">{log.message}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
