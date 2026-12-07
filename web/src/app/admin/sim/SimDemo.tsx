"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { AdminButton } from "@/components/admin/AdminButton";
import { LoadingState } from "@/components/admin/AdminStates";
import { useClaimBridge } from "@/components/admin/BridgeMonitor";
import { SUPABASE_CONFIGURED } from "@/components/admin/useDroneLogs";
import { cn } from "@/components/ui/cn";
import { crashRandomDrone } from "@/components/sim/flight";
import { SwarmConsole } from "@/components/sim/SwarmConsole";
import { useSwarmDrones } from "@/components/sim/useSwarmDrones";
import { useSwarmLink, type SwarmLink } from "@/components/sim/useSwarmLink";
import {
  liveGameStatus,
  useLiveGame,
  useReportGames,
  type AnnouncedGame,
  type LiveGameTarget,
} from "@/components/admin/useLiveGame";
import { Select } from "@/components/admin/AdminField";
import { gameDrones, type DroneLogInput } from "@/lib/drone";
import { drawingDronesFrom, maxDrawingDrones, stageFor, type Stage } from "@/lib/swarm";
import { mockStrokes } from "@/lib/mocks";
import { DEMO_SWARM_ID, type Drone, type DroneLog, type PlayArea, type Stroke } from "@/lib/types";

const NO_STROKES: Stroke[] = [];
const EVENT_STYLE: Record<DroneLogInput["level"], string> = {
  info: "text-ink-muted",
  warn: "text-warning",
  error: "text-danger",
};

/**
 * The stage of the sim: a running game's own (its play area and drones, from start_round, or before the first
 * round we hear from the host's Presence, so a refresh keeps the game outdoors), so the sim flies
 * exactly what the phones' ink allowed. Without a game: every virtual drone draws (minus reserves), indoors when
 * they fit under the classroom's 10 m ceiling, else outdoors.
 */
function useSimStage(rows: Drone[], round: { droneCount: number; area?: PlayArea; ceilingHeight?: number | null } | null) {
  const virtual = rows.filter((row) => row.type === "virtual").length;
  const demoCount = drawingDronesFrom(virtual);
  const droneCount = round?.droneCount ?? demoCount;
  const area: PlayArea = round ? (round.area ?? "indoor") : demoCount <= maxDrawingDrones("indoor") ? "indoor" : "outdoor";
  const ceilingHeight = round ? round.ceilingHeight : null;
  return useMemo<Stage>(() => stageFor({ area, ceilingHeight, droneCount }), [area, ceilingHeight, droneCount]);
}

/** How often the mock bridge sends telemetry, like the real bridge (a few times a second). */
const MOCK_TELEMETRY_MS = 500;

type LiveProps = {
  /** The running game the sim shows; null: no game runs, the demo round. */
  live: LiveGameTarget | null;
  /** Every running game: more than one gives a choice. */
  games: LiveGameTarget[];
  onPick: (code: string) => void;
  /** The games announced on the channel this sim holds (see useRunningGames in SimStage). */
  onGames: (swarmId: string, games: AnnouncedGame[]) => void;
};

/**
 * The demo swarm (supabase/seed.sql, or the mock swarm without a database) in
 * the SwarmConsole the host screen uses, with a Demo round button in the sim's
 * toolbar to play a round by hand: fly the mock drawing, crash a drone, end the
 * round, and a mock bridge that sends telemetry for the real drone.
 * A running game shows on its own: its swarm flies its drawings instead (mode 1), as on the room page.
 */
export function SimDemo({ toolbarExtra, ...liveProps }: { toolbarExtra?: ReactNode } & LiveProps) {
  const { live } = liveProps;
  const loaded = useSwarmDrones(live?.swarmId ?? DEMO_SWARM_ID);
  if (!loaded) {
    return (
      <LoadingState
        label={live ? "Loading the swarm of the game…" : "Loading the demo swarm…"}
        rows={0}
        className="p-6"
      />
    );
  }
  // Another swarm: a fresh sim, with its own drones and channel.
  return (
    <Demo
      key={live?.swarmId ?? DEMO_SWARM_ID}
      drones={loaded.drones}
      mock={loaded.source === "mock"}
      toolbarExtra={toolbarExtra}
      {...liveProps}
    />
  );
}

function Demo({
  drones: rows,
  mock,
  toolbarExtra,
  live,
  games,
  onPick,
  onGames,
}: { drones: Drone[]; mock: boolean; toolbarExtra?: ReactNode } & LiveProps) {
  const swarmId = rows[0]?.swarm_id ?? live?.swarmId ?? DEMO_SWARM_ID;
  // Live game: the drones fly the finished drawing and go home at the end of the round. The emergency stop
  // goes out on swarm:{swarmId}, where the host screen hears it and ends the round.
  const game = useLiveGame(live?.code ?? null);
  const round = live ? game.round : null;
  // After a refresh no start_round came in yet: the host's Presence already says where the game is played.
  const announced = live?.droneCount
    ? { droneCount: live.droneCount, area: live.area, ceilingHeight: live.ceilingHeight }
    : null;
  const stage = useSimStage(rows, round ?? announced);
  // A new copy of the rows makes a new swarm: that is Reset swarm. Only the game's drones and their reserves.
  const [generation, setGeneration] = useState(0);
  const drones = useMemo(
    () => (generation >= 0 ? gameDrones(rows, stage.droneCount) : rows),
    [rows, generation, stage.droneCount],
  );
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

  const link = useSwarmLink({ swarmId, drones, onLog: log, stage });
  // The sidebar's bridge status comes from this channel while the sim is open.
  useClaimBridge(swarmId, link.bridge);
  // This sim holds swarm:{swarmId}, so it tells the stage which games run on it.
  useReportGames(swarmId, link.presence, link.connected, onGames);
  const [demoStrokes, setStrokes] = useState<Stroke[]>(NO_STROKES);
  const [mockBridge, setMockBridge] = useState(false);
  useMockBridge(link, mockBridge);

  const strokes = live ? game.strokes : demoStrokes;
  const status = live ? liveGameStatus(live.code, game) : null;
  // The host picked the next turn after a stop: fresh drones on their standby spots, like the room page.
  const [seenTurn, setSeenTurn] = useState(game.turn);
  if (seenTurn !== game.turn) {
    setSeenTurn(game.turn);
    if (link.swarm.some((drone) => drone.stopped)) setGeneration((g) => g + 1);
  }

  function reset() {
    setGeneration((g) => g + 1);
    setStrokes(NO_STROKES);
    setLogs([]);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {SUPABASE_CONFIGURED && (
        // The running game shows on its own; with several games at once, pick which one.
        <div className="flex min-h-9 items-center gap-2 border-b border-line bg-surface px-3 py-1 text-ui-sm">
          <span className="shrink-0 font-mono text-mono-sm text-accent-ink uppercase">
            {live ? `Live · ${live.code}` : "No game running"}
          </span>
          <p role="status" aria-live="polite" className="min-w-0 flex-1 truncate">
            {live ? status : "Start a game on the host screen and it shows here. Until then: Demo round."}
          </p>
          {live && games.length > 1 && (
            <Select
              aria-label="Running game to show"
              value={live.code}
              onChange={(event) => onPick(event.target.value)}
              className="w-auto shrink-0"
            >
              {games.map((game) => (
                <option key={game.code} value={game.code}>
                  Game {game.code}
                </option>
              ))}
            </Select>
          )}
        </div>
      )}
      <SwarmConsole
        className="flex-1"
        skin="light"
        link={link}
        drones={drones}
        strokes={strokes}
        loop={live ? game.round?.mode === "repeat" : false}
        stage={stage}
        turn={live ? game.turn : undefined}
        onLog={log}
        logs={mock ? logs : undefined}
        toolbarActions={
          <>
            {toolbarExtra}
            <DemoMenu
              link={link}
              live={live !== null}
              drawing={strokes.length > 0}
              mockBridge={mockBridge}
              events={logs.slice(0, 3)}
              onFly={() => setStrokes(mockStrokes)}
              onEnd={() => setStrokes(NO_STROKES)}
              onCrash={() => {
                if (
                  !crashRandomDrone(link.swarm, {
                    swarmId,
                    log: log ?? localLog,
                  })
                ) {
                  localLog({
                    swarm_id: swarmId,
                    drone_id: null,
                    level: "warn",
                    type: "demo",
                    message: "No drone holds a point yet",
                  });
                }
              }}
              onMockBridge={setMockBridge}
              onReset={reset}
            />
          </>
        }
      />
    </div>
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
  live,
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
  /** A live game draws: only the crash and the mock bridge stay here. */
  live: boolean;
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
            <h3 className="text-ui-sm text-ink-muted">
              {live ? "The live game draws: test a crash while the drones fly" : "Play a round with the mock drawing"}
            </h3>
            {!live && (
              <AdminButton variant="primary" size="sm" block disabled={drawing} onClick={onFly}>
                Fly mock drawing
              </AdminButton>
            )}
            <div className={cn("grid gap-2", live ? "grid-cols-1" : "grid-cols-2")}>
              <AdminButton size="sm" disabled={!drawing} onClick={onCrash}>
                Crash a drone
              </AdminButton>
              {!live && (
                <AdminButton size="sm" disabled={!drawing} onClick={onEnd}>
                  End round
                </AdminButton>
              )}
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
