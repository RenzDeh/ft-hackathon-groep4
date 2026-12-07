"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { SwarmConsole } from "@/components/sim/SwarmConsole";
import { useSwarmLink } from "@/components/sim/useSwarmLink";
import { buttonClasses } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { emergencyStop } from "@/lib/drone";
import { useHostAccess } from "@/lib/realtime";
import { SUPABASE_CONFIGURED } from "@/lib/supabase";
import { stageFor } from "@/lib/swarm";
import type { Drone, GameSettings, Stroke } from "@/lib/types";
import { useHostGame } from "../setupStorage";
import { useHostLink, type RoomProgress, type ToRoom } from "./roomLink";
import { useReportProgress, useRoomSwarm } from "./useRoomSwarm";

const NO_STROKES: Stroke[] = [];
const NO_ROWS: Drone[] = [];

function noopSubscribe() {
  return () => {};
}

/**
 * The room page: only the 3D sim, full screen, for a second screen or projector. In a real game the room looks
 * up at the real drones and this page stays closed. Gets its orders from the host screen in the same browser.
 */
export function HostRoom({ code }: { code: string }) {
  const isClient = useSyncExternalStore(noopSubscribe, () => true, () => false);
  // Follows the saved game (a storage event from the host window): new settings change the room without a refresh.
  const hostGame = useHostGame(code);
  if (!isClient) {
    return (
      <p role="status" className="p-10 text-body-lg text-on-sky-muted">
        Opening the room…
      </p>
    );
  }
  if (!hostGame) {
    return (
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-10">
        <Panel className="flex flex-col gap-4">
          <h1 className="font-display text-heading-2">No game {code} on this computer</h1>
          <p className="text-body text-ink-muted">
            Open the room from the host screen, in the same browser, so both windows share the game.
          </p>
          <Link href="/host" className={buttonClasses({ variant: "primary", size: "lg", block: true })}>
            Host a new game
          </Link>
        </Panel>
      </main>
    );
  }
  return <Room code={code} settings={hostGame.settings} />;
}

function Room({ code, settings }: { code: string; settings: GameSettings }) {
  const { swarmId, area, ceilingHeight, droneCount, mode } = settings;
  // The same stage as the ink on the phones: the play area of the setup, the game's drones and mode.
  const stage = useMemo(
    () => stageFor({ area, ceilingHeight, droneCount, mode }),
    [area, ceilingHeight, droneCount, mode],
  );
  const sim = useRoomSwarm(swarmId, SUPABASE_CONFIGURED, stage);
  const [flight, setFlight] = useState<{ key: string; turn: string; strokes: Stroke[] }>({
    key: "",
    turn: "",
    strokes: NO_STROKES,
  });
  const [hostSeen, setHostSeen] = useState(false);
  const report = useRef<(progress: RoomProgress) => void>(() => {});
  const startReturn = useReportProgress(sim.swarm, (progress) => report.current(progress));

  // The room's swarm on `swarm:{swarmId}`: the real drone gets LIVE status, battery and signal from the bridge.
  // Its commands still stay here (useRoomSwarm makes the swarm without `send`).
  // Same browser as the host screen, so the same user: claim again (no-op) before joining, so sending is allowed.
  const access = useHostAccess(code, swarmId);
  const link = useSwarmLink({
    swarmId,
    drones: sim.drones ?? NO_ROWS,
    onLog: sim.onLog,
    swarm: sim.swarm,
    paused: access !== "ok",
  });

  const send = useHostLink(code, (msg: ToRoom) => {
    setHostSeen(true);
    if (msg.type === "emergency_stop") {
      // Whoever pressed the stop logged it. Pressed here (operator tab), the drones are already landing.
      if (!sim.swarm.some((drone) => drone.stopped)) emergencyStop(sim.swarm, { swarmId }, msg.reason);
      return;
    }
    if (msg.type === "reset") {
      sim.reset();
      setFlight({ key: "", turn: "", strokes: NO_STROKES });
      return;
    }
    // The host repeats its state (when the room opens, when it changes): only a new flight plan moves the drones.
    const key = `${msg.turn}:${msg.drones}`;
    if (key === flight.key) return;
    if (msg.drones === "standby") startReturn();
    setFlight({ key, turn: msg.turn, strokes: msg.drones === "flying" && msg.strokes.length > 0 ? msg.strokes : NO_STROKES });
  });
  useEffect(() => {
    report.current = (progress) => send({ type: "progress", ...progress });
  }, [send]);

  return (
    <main className="relative h-dvh w-full overflow-hidden">
      {sim.drones ? (
        // Operator button and emergency stop (also the space bar) in the toolbar; the operator tab opens next to the view.
        <SwarmConsole
          link={link}
          drones={sim.drones}
          strokes={flight.strokes}
          loop={settings.mode === "repeat"}
          stage={stage}
          turn={flight.turn}
          onLog={sim.onLog}
          variant="host"
          onEmergencyStop={(msg) => send({ type: "emergency_stop", reason: msg.reason ?? "Emergency stop pressed in the room" })}
        />
      ) : (
        <p role="status" className="grid h-full place-items-center text-body-lg text-on-sky-muted">
          Loading the swarm…
        </p>
      )}
      {!hostSeen && (
        <p
          role="status"
          className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-pill border-3 border-ink bg-paper px-5 py-2 text-label text-ink shadow-chunky-sm"
        >
          Room for game {code} · waiting for the host screen…
        </p>
      )}
    </main>
  );
}
