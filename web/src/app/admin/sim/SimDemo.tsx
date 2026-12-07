"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { AdminButton } from "@/components/admin/AdminButton";
import { EmergencyStop } from "@/components/admin/EmergencyStop";
import { OperatorTab } from "@/components/admin/OperatorTab";
import { cn } from "@/components/ui/cn";
import { crashRandomDrone } from "@/components/sim/flight";
import { SwarmSim } from "@/components/sim/SwarmSim";
import { createSwarm, type DroneLogInput } from "@/lib/drone";
import { mockDrones, mockStrokes, mockSwarm } from "@/lib/mocks";
import type { DroneLog, Stroke } from "@/lib/types";

const NO_STROKES: Stroke[] = [];
const EVENT_STYLE: Record<DroneLogInput["level"], string> = {
  info: "text-accent-ink",
  warn: "text-warning",
  error: "text-danger",
};

/**
 * The sim with the mock swarm next to the operator tab, and a Demo round
 * button in the sim's toolbar to play a round by hand: fly the mock drawing,
 * crash a drone, end the round. Stands in for the host screen until the game
 * sends real drawings.
 */
export function SimDemo() {
  const [swarm, setSwarm] = useState(() => createSwarm(mockDrones));
  const [strokes, setStrokes] = useState<Stroke[]>(NO_STROKES);
  const [logs, setLogs] = useState<DroneLog[]>([]);
  const [open, setOpen] = useState(false);
  const [operatorOpen, setOperatorOpen] = useState(false);
  const panelId = useId();
  const operatorId = useId();
  const closeOperator = useRef<HTMLButtonElement>(null);
  const nextId = useRef(-1);
  const drawing = strokes.length > 0;
  const events = logs.slice(0, 3);

  // The drone_logs rows of lib/drone.ts, kept on this screen instead of written to the database: this is mock data.
  // Negative ids, so they never clash with rows from the table.
  const log = useCallback((entry: DroneLogInput) => {
    const row: DroneLog = {
      id: nextId.current--,
      swarm_id: entry.swarm_id,
      drone_id: entry.drone_id,
      level: entry.level,
      type: entry.type,
      message: entry.message,
      data: entry.data ?? null,
      created_at: new Date().toISOString(),
    };
    setLogs((current) => [row, ...current].slice(0, 50));
  }, []);

  useEffect(() => {
    if (!open && !operatorOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      setOperatorOpen(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open, operatorOpen]);

  // The panel opens with the focus on its Close button, so a keyboard user lands in it.
  useEffect(() => {
    if (operatorOpen) closeOperator.current?.focus();
  }, [operatorOpen]);

  function crash() {
    if (!crashRandomDrone(swarm, { swarmId: mockSwarm.id, log })) {
      log({ swarm_id: mockSwarm.id, drone_id: null, level: "warn", type: "demo", message: "No drone holds a point yet" });
    }
  }

  function reset() {
    setSwarm(createSwarm(mockDrones));
    setStrokes(NO_STROKES);
    setLogs([]);
  }

  const demo = (
    <>
      <AdminButton
        variant={operatorOpen ? "secondary" : "ghost"}
        aria-expanded={operatorOpen}
        aria-controls={operatorId}
        onClick={() => setOperatorOpen(!operatorOpen)}
        className="shrink-0"
      >
        Operator
      </AdminButton>
      <AdminButton
        variant={open ? "secondary" : "ghost"}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
        className="shrink-0"
      >
        {open ? "Close demo" : "Demo round"}
      </AdminButton>

      {open && (
        // Opens under the toolbar, over the 3D view; stays open while you watch the drones.
        <section
          id={panelId}
          aria-label="Demo round"
          className="absolute top-full right-2 mt-2 flex w-80 max-w-[calc(100%-1rem)] flex-col gap-4 rounded-md border border-line bg-surface-raised p-4 shadow-raised"
        >
          <div className="flex flex-col gap-2">
            <h3 className="text-caption text-ink-muted uppercase">Play a round with the mock drawing</h3>
            <AdminButton variant="primary" block disabled={drawing} onClick={() => setStrokes(mockStrokes)}>
              Fly mock drawing
            </AdminButton>
            <div className="flex flex-wrap gap-2">
              <AdminButton disabled={!drawing} onClick={crash} className="flex-1 whitespace-nowrap">
                Crash a drone
              </AdminButton>
              <AdminButton
                disabled={!drawing}
                onClick={() => setStrokes(NO_STROKES)}
                className="flex-1 whitespace-nowrap"
              >
                End round
              </AdminButton>
            </div>
            <AdminButton variant="ghost" block onClick={reset}>
              Reset swarm
            </AdminButton>
          </div>

          <ul
            role="log"
            aria-live="polite"
            aria-label="Flight events"
            className="flex flex-col gap-1 border-t border-line pt-3 text-label"
          >
            {events.length === 0 && (
              <li className="text-ink-muted">
                {drawing ? "The drones fly the drawing one by one." : "All drones on standby."}
              </li>
            )}
            {events.map((event) => (
              <li key={event.id} className="flex min-w-0 gap-2">
                <span className={cn("shrink-0 font-mono text-code uppercase", EVENT_STYLE[event.level])}>
                  {event.type.replaceAll("_", " ")}
                </span>
                <span className="min-w-0">{event.message}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );

  return (
    // The sim fills the screen; the operator tab opens as a panel over the right side (all of it on a phone).
    <div className="relative h-dvh">
      <SwarmSim drones={mockDrones} swarm={swarm} strokes={strokes} onLog={log} toolbarActions={demo} />
      {/* The stop stays in view while the operator tab is closed; the tab has its own. Space works here. */}
      <EmergencyStop
        swarmId={mockSwarm.id}
        swarm={swarm}
        onLog={log}
        hotkey={!operatorOpen}
        className={cn(
          "absolute right-4 bottom-4 left-4 z-10 sm:left-auto sm:w-96",
          operatorOpen && "hidden",
        )}
      />
      {/* Stays mounted while closed, so the logs keep coming in. */}
      <div
        id={operatorId}
        hidden={!operatorOpen}
        className="absolute inset-y-0 right-0 z-20 w-full border-line shadow-raised sm:w-[32rem] sm:border-l"
      >
        <OperatorTab
          swarmId={mockSwarm.id}
          drones={mockDrones}
          swarm={swarm}
          logs={logs}
          onLog={log}
          hotkey={operatorOpen}
          actions={
            <AdminButton ref={closeOperator} variant="ghost" onClick={() => setOperatorOpen(false)}>
              Close
            </AdminButton>
          }
        />
      </div>
    </div>
  );
}
