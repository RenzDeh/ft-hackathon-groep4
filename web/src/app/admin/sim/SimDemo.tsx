"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { AdminButton } from "@/components/admin/AdminButton";
import { LoadingState } from "@/components/admin/AdminStates";
import { useClaimBridge } from "@/components/admin/BridgeMonitor";
import { cn } from "@/components/ui/cn";
import { crashRandomDrone } from "@/components/sim/flight";
import { SwarmConsole } from "@/components/sim/SwarmConsole";
import { useSwarmDrones } from "@/components/sim/useSwarmDrones";
import { useSwarmLink, type SwarmLink } from "@/components/sim/useSwarmLink";
import type { DroneLogInput } from "@/lib/drone";
import { mockStrokes } from "@/lib/mocks";
import { DEMO_SWARM_ID, type Drone, type DroneLog, type Stroke } from "@/lib/types";

const NO_STROKES: Stroke[] = [];
const EVENT_STYLE: Record<DroneLogInput["level"], string> = {
  info: "text-ink-muted",
  warn: "text-warning",
  error: "text-danger",
};

/** How often the mock bridge sends telemetry, like the real bridge (a few times a second). */
const MOCK_TELEMETRY_MS = 500;

/**
 * The demo swarm (supabase/seed.sql, or the mock swarm without a database) in
 * the SwarmConsole the host screen uses, with a Demo round button in the sim's
 * toolbar to play a round by hand: fly the mock drawing, crash a drone, end the
 * round, and a mock bridge that sends telemetry for the real drone.
 */
export function SimDemo({ toolbarExtra }: { toolbarExtra?: ReactNode }) {
  const loaded = useSwarmDrones(DEMO_SWARM_ID);
  if (!loaded) {
    return <LoadingState label="Loading the demo swarm…" rows={0} className="p-6" />;
  }
  return <Demo drones={loaded.drones} mock={loaded.source === "mock"} toolbarExtra={toolbarExtra} />;
}

function Demo({ drones: rows, mock, toolbarExtra }: { drones: Drone[]; mock: boolean; toolbarExtra?: ReactNode }) {
  const swarmId = rows[0]?.swarm_id ?? DEMO_SWARM_ID;
  // A new copy of the rows makes a new swarm: that is Reset swarm.
  const [generation, setGeneration] = useState(0);
  const drones = useMemo(() => (generation >= 0 ? [...rows] : rows), [rows, generation]);
  const [logs, setLogs] = useState<DroneLog[]>([]);
  const nextId = useRef(-1);

  // Mock swarm: the drone_logs rows of lib/drone.ts stay on this screen (negative ids, never clashing with
  // rows from the table). Demo swarm from the database: the default, the drone_logs table.
  const localLog = useCallback((entry: DroneLogInput) => {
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
  const log = mock ? localLog : undefined;

  const link = useSwarmLink({ swarmId, drones, onLog: log });
  // The sidebar's bridge status comes from this channel while the sim is open.
  useClaimBridge(swarmId, link.bridge);
  const [strokes, setStrokes] = useState<Stroke[]>(NO_STROKES);
  const [mockBridge, setMockBridge] = useState(false);
  useMockBridge(link, mockBridge);

  function reset() {
    setGeneration((g) => g + 1);
    setStrokes(NO_STROKES);
    setLogs([]);
  }

  return (
    <SwarmConsole
      className="flex-1"
      skin="light"
      link={link}
      drones={drones}
      strokes={strokes}
      onLog={log}
      logs={mock ? logs : undefined}
      toolbarActions={
        <>
        {toolbarExtra}
        <DemoMenu
          link={link}
          drawing={strokes.length > 0}
          mockBridge={mockBridge}
          events={logs.slice(0, 3)}
          onFly={() => setStrokes(mockStrokes)}
          onEnd={() => setStrokes(NO_STROKES)}
          onCrash={() => {
            if (!crashRandomDrone(link.swarm, { swarmId, log: log ?? localLog })) {
              localLog({ swarm_id: swarmId, drone_id: null, level: "warn", type: "demo", message: "No drone holds a point yet" });
            }
          }}
          onMockBridge={setMockBridge}
          onReset={reset}
        />
        </>
      }
    />
  );
}

/**
 * Stands in for the bridge (bridge/main.py) until it sends telemetry: the real
 * drone is connected, on standby, with a slowly emptying battery in volts and
 * a signal that moves a little. Goes through link.receive, the same path as a
 * message from the channel.
 */
function useMockBridge(link: SwarmLink, on: boolean) {
  const { receive, swarm, swarmId } = link;
  useEffect(() => {
    if (!on) return;
    const started = Date.now();
    const send = () => {
      const minutes = (Date.now() - started) / 60_000;
      for (const drone of swarm) {
        if (drone.type !== "real") continue;
        receive({
          type: "drone_telemetry",
          swarmId,
          droneId: drone.id,
          status: drone.stopped ? "landed" : "standby",
          position: drone.position,
          battery: Math.max(3.0, 4.1 - minutes * 0.05),
          rssi: -42 - Math.round(Math.random() * 6),
        });
      }
    };
    send();
    const id = window.setInterval(send, MOCK_TELEMETRY_MS);
    return () => window.clearInterval(id);
  }, [on, receive, swarm, swarmId]);
}

function DemoMenu({
  link,
  drawing,
  mockBridge,
  events,
  onFly,
  onEnd,
  onCrash,
  onMockBridge,
  onReset,
}: {
  link: SwarmLink;
  drawing: boolean;
  mockBridge: boolean;
  events: DroneLog[];
  onFly: () => void;
  onEnd: () => void;
  onCrash: () => void;
  onMockBridge: (on: boolean) => void;
  onReset: () => void;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);

  return (
    <>
      <AdminButton
        variant={open ? "secondary" : "ghost"}
        size="sm"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        {open ? "Close demo" : "Demo round"}
      </AdminButton>

      {open && (
        // Opens under the toolbar, over the 3D view; stays open while you watch the drones.
        <section
          id={panelId}
          aria-label="Demo round"
          className="absolute top-full right-2 mt-1 flex w-80 max-w-[calc(100%-1rem)] flex-col rounded-md border border-line bg-surface-raised text-ui shadow-raised"
        >
          <div className="flex flex-col gap-2 p-3">
            <h3 className="text-ui-sm text-ink-muted">Play a round with the mock drawing</h3>
            <AdminButton variant="primary" size="sm" block disabled={drawing} onClick={onFly}>
              Fly mock drawing
            </AdminButton>
            <div className="grid grid-cols-2 gap-2">
              <AdminButton size="sm" disabled={!drawing} onClick={onCrash}>
                Crash a drone
              </AdminButton>
              <AdminButton size="sm" disabled={!drawing} onClick={onEnd}>
                End round
              </AdminButton>
            </div>
            <AdminButton variant="ghost" size="sm" block onClick={onReset}>
              Reset swarm
            </AdminButton>
          </div>

          <div className="flex flex-col gap-2 border-t border-line p-3">
            <h3 className="text-ui-sm text-ink-muted">Real drone</h3>
            <AdminButton size="sm" block aria-pressed={mockBridge} onClick={() => onMockBridge(!mockBridge)}>
              {mockBridge ? "Stop mock bridge" : "Start mock bridge"}
            </AdminButton>
            <p className="text-ui-sm text-ink-muted">
              {link.bridge === "connected"
                ? "Telemetry comes in: the real drone is LIVE."
                : link.bridge === "no_drone"
                  ? "The bridge runs, but the real drone is offline: the sim runs on."
                  : "No telemetry: the real drone is not connected, the sim runs on."}
            </p>
          </div>

          <ul
            role="log"
            aria-live="polite"
            aria-label="Flight events"
            className="flex flex-col gap-1 border-t border-line p-3 text-ui-sm"
          >
            {events.length === 0 && (
              <li className="text-ink-muted">
                {drawing ? "The drones fly the drawing one by one." : "All drones on standby."}
              </li>
            )}
            {events.map((event) => (
              <li key={event.id} className="flex min-w-0 gap-2">
                <span className={cn("shrink-0 font-mono text-mono-sm uppercase", EVENT_STYLE[event.level])}>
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
}
