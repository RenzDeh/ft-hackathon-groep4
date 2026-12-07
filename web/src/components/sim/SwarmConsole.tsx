"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AdminButton } from "@/components/admin/AdminButton";
import { AdminStatusBadge } from "@/components/admin/AdminStatusBadge";
import { useEmergencyStop } from "@/components/admin/EmergencyStop";
import { OperatorTab } from "@/components/admin/OperatorTab";
import { SUPABASE_CONFIGURED } from "@/components/admin/useDroneLogs";
import { cn } from "@/components/ui/cn";
import { writeDroneLog, type DroneLogInput } from "@/lib/drone";
import type { Stage } from "@/lib/swarm";
import type { Drone, DroneLog, EmergencyStopMessage, Stroke } from "@/lib/types";
import { SwarmSim } from "./SwarmSim";
import type { SwarmLink } from "./useSwarmLink";

export type SwarmConsoleProps = {
  /** From useSwarmLink: the live drones and the channel `swarm:{swarmId}`. */
  link: SwarmLink;
  /** The rows the link was made from (useSwarmDrones). */
  drones: Drone[];
  /**
   * The drawing the drones fly. For the game: `game.drawingDone ? game.strokes : []`, so the drones
   * fly the finished drawing and go back to standby at the end of the round.
   */
  strokes?: Stroke[];
  /** Repeat mode: the drones fly `strokes` as a loop with a fading trail (`game.settings.mode === "repeat"`). */
  loop?: boolean;
  /** Where the drones fly and how big the board is: the same stage the link's swarm was made with. */
  stage?: Stage;
  /** Changes on every new turn: drones still on their way home are parked at once. */
  turn?: string;
  /** `host` sizes everything for a projector and turns on the space bar for the stop. */
  variant?: "host" | "admin";
  /**
   * `light`: the HTML around the 3D view (toolbar, panels) follows the light admin pages. Default `dark`,
   * the console look of the host screen. The 3D room and the drones look the same in both.
   */
  skin?: "dark" | "light";
  /**
   * Also called after an emergency stop, which is already sent on `swarm:{swarmId}` (bridge):
   * send it on `game:{code}` too, so game.ts ends the round.
   */
  onEmergencyStop?: (msg: EmergencyStopMessage) => void;
  /** Where log lines go (takeover, emergency stop). Default: the drone_logs table, when Supabase is set up. */
  onLog?: (entry: DroneLogInput) => void;
  /** Log lines that are not in the database (mock data), shown in the operator tab. */
  logs?: DroneLog[];
  /** Extra buttons in the sim's toolbar, before Operator. */
  toolbarActions?: ReactNode;
  interactive?: boolean;
  className?: string;
};

/**
 * The swarm as one block for the host screen: the 3D sim, and an Operator
 * button in its toolbar that opens the operator tab next to the sim. Nothing
 * covers the 3D view: the emergency stop is the space bar (and the big button
 * in the operator tab); while it is on, the toolbar says so, with Resume.
 * Fills the box its parent gives it.
 *
 * ```tsx
 * const swarm = useSwarmDrones(game.settings.swarmId);
 * const link = useSwarmLink({ swarmId: game.settings.swarmId, drones: swarm?.drones ?? [] });
 * <SwarmConsole link={link} drones={swarm?.drones ?? []} strokes={game.drawingDone ? game.strokes : []} variant="host" />
 * ```
 */
export function SwarmConsole({
  link,
  drones,
  strokes,
  loop,
  stage,
  turn,
  variant = "admin",
  skin = "dark",
  onEmergencyStop,
  onLog,
  logs,
  toolbarActions,
  interactive = true,
  className,
}: SwarmConsoleProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const close = useRef<HTMLButtonElement>(null);
  const host = variant === "host";
  const log = onLog ?? (SUPABASE_CONFIGURED ? writeDroneLog : undefined);

  const { send } = link;
  const stopped = useCallback(
    (msg: EmergencyStopMessage) => {
      send(msg);
      onEmergencyStop?.(msg);
    },
    [send, onEmergencyStop],
  );

  useEffect(() => {
    if (!open) return;
    close.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Space = emergency stop, from anywhere on the screen. While the operator tab is open, its own stop listens.
  const stop = useEmergencyStop({ swarmId: link.swarmId, swarm: link.swarm, onEmergencyStop: stopped, onLog: log, hotkey: !open });
  const size = host ? "lg" : "sm";

  const actions = (
    <>
      {toolbarActions}
      <AdminButton
        variant={open ? "secondary" : "ghost"}
        size={size}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        Operator
      </AdminButton>
      {stop.active ? (
        <div role="status" className="flex shrink-0 items-center justify-end gap-2">
          <AdminStatusBadge tone="danger" large={host}>
            {stop.landing > 0 ? `Stopped · ${stop.landing} landing` : "Stopped · all landed"}
          </AdminStatusBadge>
          <AdminButton size={size} onClick={stop.resume}>
            Resume
          </AdminButton>
        </div>
      ) : (
        // Always in view, never in a menu: one click lands every drone. Space does the same.
        <AdminButton
          variant="stop"
          size={size}
          onClick={stop.stop}
          aria-keyshortcuts="Space"
          aria-label="Emergency stop: land all drones (Space)"
        >
          Emergency stop
          <kbd className="hidden rounded-xs border border-on-danger/40 px-1 font-mono text-mono-sm font-normal sm:inline">Space</kbd>
        </AdminButton>
      )}
    </>
  );

  return (
    // The operator tab opens next to the 3D view (below it on a phone): the view gets smaller, never covered.
    <div className={cn("flex h-full min-h-0 w-full flex-col overflow-hidden md:flex-row", className)}>
      <div className="min-h-0 min-w-0 flex-1">
        <SwarmSim
          drones={drones}
          swarm={link.swarm}
          strokes={strokes}
          loop={loop}
          stage={stage}
          turn={turn}
          onLog={log}
          variant={variant}
          skin={skin}
          interactive={interactive}
          toolbarActions={actions}
        />
      </div>

      {/* Stays mounted while closed, so the logs keep coming in. */}
      <div
        id={panelId}
        hidden={!open}
        className={cn(
          "h-1/2 w-full shrink-0 border-t border-line md:h-auto md:border-t-0 md:border-l",
          host ? "md:w-lg xl:w-160" : "md:w-sm lg:w-lg",
        )}
      >
        <OperatorTab
          swarmId={link.swarmId}
          drones={drones}
          swarm={link.swarm}
          signals={link.signals}
          bridge={link.bridge}
          logs={logs}
          onLog={log}
          onEmergencyStop={stopped}
          variant={variant}
          skin={skin}
          hotkey={open}
          actions={
            <AdminButton ref={close} variant="ghost" size={size} onClick={() => setOpen(false)}>
              Close
            </AdminButton>
          }
        />
      </div>
    </div>
  );
}
