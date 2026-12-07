"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { AdminButton } from "@/components/admin/AdminButton";
import { cn } from "@/components/ui/cn";
import { crashRandomDrone } from "@/components/sim/flight";
import { SwarmSim } from "@/components/sim/SwarmSim";
import { createSwarm, type DroneLogInput } from "@/lib/drone";
import { mockDrones, mockStrokes, mockSwarm } from "@/lib/mocks";
import type { Stroke } from "@/lib/types";

const NO_STROKES: Stroke[] = [];
const EVENT_STYLE: Record<DroneLogInput["level"], string> = {
  info: "text-accent-ink",
  warn: "text-warning",
  error: "text-danger",
};

type LoggedEvent = { key: number; label: string; level: DroneLogInput["level"]; message: string };

/**
 * The sim with the mock swarm, and a Demo round button in its toolbar to play
 * a round by hand: fly the mock drawing, crash a drone, end the round. Stands
 * in for the host screen until the game sends real drawings.
 */
export function SimDemo() {
  const [swarm, setSwarm] = useState(() => createSwarm(mockDrones));
  const [strokes, setStrokes] = useState<Stroke[]>(NO_STROKES);
  const [events, setEvents] = useState<LoggedEvent[]>([]);
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const drawing = strokes.length > 0;

  const add = useCallback((label: string, level: DroneLogInput["level"], message: string) => {
    setEvents((current) => [{ key: Date.now() + Math.random(), label, level, message }, ...current].slice(0, 3));
  }, []);
  // The drone_logs rows of lib/drone.ts, shown here instead of written to the database: this is mock data.
  const log = useCallback((entry: DroneLogInput) => add(entry.type.replace("_", " "), entry.level, entry.message), [add]);

  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);

  function crash() {
    if (!crashRandomDrone(swarm, { swarmId: mockSwarm.id, log })) {
      add("Demo", "warn", "No drone holds a point yet");
    }
  }

  function reset() {
    setSwarm(createSwarm(mockDrones));
    setStrokes(NO_STROKES);
    setEvents([]);
  }

  const demo = (
    <>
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
              <li key={event.key} className="flex min-w-0 gap-2">
                <span className={cn("shrink-0 font-mono text-code uppercase", EVENT_STYLE[event.level])}>
                  {event.label}
                </span>
                <span className="min-w-0">{event.message}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );

  return <SwarmSim drones={mockDrones} swarm={swarm} strokes={strokes} onLog={log} toolbarActions={demo} />;
}
