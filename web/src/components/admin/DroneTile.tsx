import { memo } from "react";
import { cn } from "@/components/ui/cn";
import { LOW_BATTERY } from "@/lib/drone";
import type { DroneStatus, DroneType } from "@/lib/types";
import { AdminStatusBadge, type AdminStatusTone } from "./AdminStatusBadge";

/** What a tile shows: plain values, so a tile only renders again when one of them changes. */
export type DroneTileData = {
  id: string;
  name: string;
  type: DroneType;
  /** Radio address of a real drone. */
  address: string | null;
  status: DroneStatus;
  /** 0..1, rounded to whole percents. */
  battery: number;
  /** Height above the floor in metres, rounded to 0.1. */
  height: number;
  /** Signal strength from the bridge (`rssi` in drone_telemetry), real drones only. */
  signal: number | null;
  /** After an emergency stop: the drone lands and ignores new commands. */
  stopped: boolean;
  /** The reserve drone that took over the point of this crashed drone. */
  reserveName: string | null;
};

/** The status in words: never colour alone. */
export function droneState(drone: Pick<DroneTileData, "status" | "battery" | "stopped">): {
  tone: AdminStatusTone;
  label: string;
} {
  if (drone.status === "crashed") return { tone: "danger", label: "Crashed" };
  if (drone.status === "disconnected") return { tone: "danger", label: "Not connected" };
  if (drone.stopped && drone.status === "flying") return { tone: "warning", label: "Landing" };
  if (drone.battery < LOW_BATTERY) return { tone: "warning", label: "Battery low" };
  if (drone.status === "flying") return { tone: "success", label: "Flying" };
  if (drone.status === "landed") return { tone: "neutral", label: "Landed" };
  return { tone: "neutral", label: "Standby" };
}

/**
 * One drone in the operator tab and the admin (DroneTile of the first design
 * system): name, type, address, battery and status. A crashed drone gets a
 * red border and says which reserve takes over; the real drone is LIVE.
 */
export const DroneTile = memo(function DroneTile({ drone, large = false }: { drone: DroneTileData; large?: boolean }) {
  const real = drone.type === "real";
  const crashed = drone.status === "crashed";
  const offline = crashed || drone.status === "disconnected";
  const lowBattery = !offline && drone.battery < LOW_BATTERY;
  const state = droneState(drone);

  const captionSize = large ? "text-label uppercase" : "text-ui-sm";
  const caption = cn("text-ink-muted", captionSize);
  const number = cn("font-mono font-medium tabular-nums", large ? "text-heading-3" : "text-[15px] leading-5");

  let detail: string;
  if (real) detail = drone.address ?? "No radio address";
  else if (crashed) detail = drone.reserveName ? `Reserve ${drone.reserveName} takes over` : "No reserve took over";
  else detail = "Simulated";

  return (
    <li
      className={cn(
        "grid min-w-0 content-start rounded-md border bg-surface-raised",
        large ? "gap-3 p-5" : "gap-2 p-3",
        crashed ? "border-danger" : "border-line",
      )}
    >
      <div className="flex min-w-0 items-center justify-between gap-2">
        <span className={cn("min-w-0 truncate font-medium", large ? "text-body-lg" : "text-ui")}>{drone.name}</span>
        <AdminStatusBadge tone={state.tone} large={large}>
          {state.label}
        </AdminStatusBadge>
      </div>

      <div className={cn("flex items-center justify-between gap-2", large ? "min-h-9" : "min-h-6")}>
        <span className={cn("flex items-center gap-1.5 text-ink-muted", large ? "text-label" : "text-ui-sm")}>
          <span aria-hidden className={cn("size-1.5 rounded-pill", real ? "bg-brand" : "bg-accent")} />
          {real ? "Real · dry run" : "Virtual"}
        </span>
        {real && drone.status !== "disconnected" && (
          <AdminStatusBadge tone="live" large={large}>
            LIVE
          </AdminStatusBadge>
        )}
      </div>

      <span className={cn("font-mono text-ink-muted", real ? "truncate" : "text-pretty", large ? "text-body" : "text-mono-sm")}>
        {detail}
      </span>

      <dl className="grid grid-cols-2 gap-2 border-t border-line-subtle pt-2">
        <div className="grid gap-0.5">
          <dt className={caption}>Battery</dt>
          <dd className={cn(number, lowBattery && "text-warning")}>
            {offline ? "—" : `${Math.round(drone.battery * 100)}%`}
          </dd>
        </div>
        <div className="grid gap-0.5">
          <dt className={caption}>{real ? "Signal" : "Height"}</dt>
          <dd className={number}>
            {real
              ? drone.signal === null || offline
                ? "—"
                : `${Math.round(drone.signal)} dBm`
              : `${drone.height.toFixed(1)} m`}
          </dd>
        </div>
      </dl>
    </li>
  );
});
