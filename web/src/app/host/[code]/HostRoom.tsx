"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { SwarmSim } from "@/components/sim/SwarmSim";
import { buttonClasses } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { emergencyStop } from "@/lib/drone";
import type { Stroke } from "@/lib/types";
import { loadHostGame } from "../setupStorage";
import { useHostLink, type RoomProgress, type ToRoom } from "./roomLink";
import { useReportProgress, useRoomSwarm } from "./useRoomSwarm";

const REALTIME_READY = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
const NO_STROKES: Stroke[] = [];

function noopSubscribe() {
  return () => {};
}

/**
 * The room page: only the 3D sim, full screen, for a second screen or projector. In a real game the room looks
 * up at the real drones and this page stays closed. Gets its orders from the host screen in the same browser.
 */
export function HostRoom({ code }: { code: string }) {
  const isClient = useSyncExternalStore(noopSubscribe, () => true, () => false);
  if (!isClient) {
    return (
      <p role="status" className="p-10 text-body-lg text-on-sky-muted">
        Opening the room…
      </p>
    );
  }
  const hostGame = loadHostGame(code);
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
  return <Room code={code} swarmId={hostGame.settings.swarmId} />;
}

function Room({ code, swarmId }: { code: string; swarmId: string }) {
  const sim = useRoomSwarm(swarmId, REALTIME_READY);
  const [flight, setFlight] = useState<{ key: string; strokes: Stroke[] }>({ key: "", strokes: NO_STROKES });
  const [hostSeen, setHostSeen] = useState(false);
  const report = useRef<(progress: RoomProgress) => void>(() => {});
  const startReturn = useReportProgress(sim.swarm, (progress) => report.current(progress));

  const send = useHostLink(code, (msg: ToRoom) => {
    setHostSeen(true);
    if (msg.type === "emergency_stop") {
      emergencyStop(sim.swarm, { swarmId, log: sim.onLog }, msg.reason);
      return;
    }
    if (msg.type === "reset") {
      sim.reset();
      setFlight({ key: "", strokes: NO_STROKES });
      return;
    }
    // The host repeats its state (when the room opens, when it changes): only a new flight plan moves the drones.
    const key = `${msg.turn}:${msg.drones}`;
    if (key === flight.key) return;
    if (msg.drones === "standby") startReturn();
    setFlight({ key, strokes: msg.drones === "flying" && msg.strokes.length > 0 ? msg.strokes : NO_STROKES });
  });
  useEffect(() => {
    report.current = (progress) => send({ type: "progress", ...progress });
  }, [send]);

  return (
    <main className="relative h-dvh w-full overflow-hidden">
      {sim.drones ? (
        <SwarmSim
          drones={sim.drones}
          swarm={sim.swarm}
          strokes={flight.strokes}
          onLog={sim.onLog}
          variant="host"
          interactive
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
