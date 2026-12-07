"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/components/ui/cn";
import {
  emergencyStop,
  resetEmergency,
  writeDroneLog,
  type DroneLogInput,
  type SwarmDrone,
} from "@/lib/drone";
import { standbyPositions } from "@/lib/swarm";
import type { EmergencyStopMessage } from "@/lib/types";
import { AdminButton } from "./AdminButton";
import { SUPABASE_CONFIGURED } from "./useDroneLogs";

/** How often a stop button reads the drones, so every copy of it (operator tab, host screen) shows the same state. */
const POLL_MS = 250;

export type EmergencyStopOptions = {
  swarmId: string;
  /** The live drones (`createSwarm` in lib/drone.ts), the same array the sim flies. */
  swarm: SwarmDrone[];
  /**
   * The `emergency_stop` message, after every drone in the sim got the order to land: send it with
   * `useChannel` on `swarm:{swarmId}` (the bridge lands the real drone) and on `game:{code}` (game.ts ends the round).
   */
  onEmergencyStop?: (msg: EmergencyStopMessage) => void;
  /** Where the log lines go. Default: the drone_logs table (`writeDroneLog`), when Supabase is set up. */
  onLog?: (entry: DroneLogInput) => void;
  /** The space bar stops too (host screen). Turn it on for one stop button per screen. */
  hotkey?: boolean;
};

export type EmergencyStopState = {
  /** An emergency stop is on: the drones land and ignore new commands. */
  active: boolean;
  /** Drones still on their way down. */
  landing: number;
  stop: () => void;
  resume: () => void;
};

const readLanding = (swarm: SwarmDrone[]) => swarm.filter((d) => d.stopped && d.status === "flying").length;

/** A key press that belongs to a field or a button, not to the page. */
function isTyping(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName);
}

/**
 * The emergency stop: every drone lands where it is and ignores new commands
 * (`emergencyStop` in lib/drone.ts, Renz), logged as `emergency_stop`. Resume
 * lifts the block and flies the virtual drones back to standby; the real drone
 * never gets a movement command here.
 */
export function useEmergencyStop({ swarmId, swarm, onEmergencyStop, onLog, hotkey = false }: EmergencyStopOptions): EmergencyStopState {
  const [state, setState] = useState({ active: false, landing: 0 });
  const log = onLog ?? (SUPABASE_CONFIGURED ? writeDroneLog : undefined);

  // The drones are plain objects: read them, so a stop from another button or screen shows up here too.
  useEffect(() => {
    const read = () =>
      setState((current) => {
        const next = { active: swarm.some((d) => d.stopped), landing: readLanding(swarm) };
        return next.active === current.active && next.landing === current.landing ? current : next;
      });
    const first = window.setTimeout(read, 0);
    const id = window.setInterval(read, POLL_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [swarm]);

  const stop = useCallback(() => {
    emergencyStop(swarm, { swarmId, send: onEmergencyStop, log });
    setState({ active: true, landing: readLanding(swarm) });
  }, [swarm, swarmId, onEmergencyStop, log]);

  const resume = useCallback(() => {
    resetEmergency(swarm);
    // Landed in the room: fly back to the standby spot (the same spots as createSwarm), so they can fly the next drawing.
    const homes = standbyPositions(swarm.length);
    swarm.forEach((drone, i) => {
      if (drone.type === "virtual" && drone.status === "landed") drone.goTo(homes[i]);
    });
    log?.({
      swarm_id: swarmId,
      drone_id: null,
      level: "info",
      type: "resume",
      message: "Emergency stop lifted, drones fly back to standby",
    });
    setState({ active: false, landing: 0 });
  }, [swarm, swarmId, log]);

  // Space bar = stop, unless you are typing or on a button (space clicks that button).
  const stopRef = useRef(stop);
  useEffect(() => {
    stopRef.current = stop;
  }, [stop]);
  useEffect(() => {
    if (!hotkey) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.repeat || isTyping(event.target)) return;
      event.preventDefault();
      stopRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hotkey]);

  return { ...state, stop, resume };
}

/**
 * The big round stop button of the first design system: one tap, no
 * confirmation. Always visible, at a fixed spot, never in a menu.
 */
export function EmergencyStopButton({
  onStop,
  hotkey = false,
  className,
}: {
  onStop: () => void;
  /** Says that the space bar works too. */
  hotkey?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onStop}
      aria-label="Emergency stop: land all drones"
      aria-keyshortcuts={hotkey ? "Space" : undefined}
      className={cn(
        "flex size-32 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-pill text-center sm:size-40",
        "border-6 border-danger-soft bg-danger text-on-danger ring-2 ring-danger",
        "transition-transform duration-120 ease-out active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100",
        "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus",
        className,
      )}
    >
      <span className="font-(family-name:--font-bricolage) text-heading-3 font-extrabold sm:text-[26px] sm:leading-[26px]">
        STOP
      </span>
      <span className="px-3 text-[13px] leading-4 font-semibold">Land all drones</span>
      {hotkey && <span className="hidden font-mono text-caption sm:block">Space</span>}
    </button>
  );
}

/** Shown while the stop is on: what happens, and the button to resume. Status in words. */
export function EmergencyStopBar({
  landing,
  total,
  onResume,
  large = false,
  className,
}: {
  landing: number;
  total: number;
  onResume: () => void;
  /** Projector size (host screen). */
  large?: boolean;
  className?: string;
}) {
  const what =
    landing > 0
      ? `${landing} of ${total} drones landing.`
      : "All drones are on the ground.";
  return (
    <div
      role="status"
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-danger bg-danger-soft px-4 py-3 text-ink",
        large ? "text-body-lg" : "text-label",
        className,
      )}
    >
      <p className="min-w-0 flex-1 basis-56">
        <strong className="text-danger">Emergency stop active.</strong> {what} New commands are blocked.
      </p>
      <AdminButton onClick={onResume} className={cn("shrink-0", large && "text-body-lg")}>
        Resume
      </AdminButton>
    </div>
  );
}

/**
 * Button and bar together, e.g. floating over the sim or in a corner of the
 * host screen, so the stop stays in view while the operator tab is closed.
 */
export function EmergencyStop({
  large = false,
  className,
  ...options
}: EmergencyStopOptions & { large?: boolean; className?: string }) {
  const { active, landing, stop, resume } = useEmergencyStop(options);
  return (
    // Only the button and the bar take clicks: the rest of the box lets them through (e.g. to the sim under it).
    <div className={cn("pointer-events-none flex flex-col items-end gap-3 *:pointer-events-auto", className)}>
      {active && (
        <EmergencyStopBar
          landing={landing}
          total={options.swarm.length}
          onResume={resume}
          large={large}
          className="w-full max-w-sm"
        />
      )}
      <EmergencyStopButton onStop={stop} hotkey={options.hotkey} />
    </div>
  );
}
