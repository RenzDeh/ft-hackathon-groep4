"use client";

import { useState } from "react";
import { Select } from "@/components/admin/AdminField";
import { LoadingState } from "@/components/admin/AdminStates";
import { SUPABASE_CONFIGURED } from "@/components/admin/useDroneLogs";
import {
  GameWatcher,
  liveGameStatus,
  useLiveGame,
  useReportGames,
  useRunningGames,
  type AnnouncedGame,
  type LiveGameTarget,
} from "@/components/admin/useLiveGame";
import { useSwarms } from "@/components/admin/useSwarms";
import { SwarmSim } from "@/components/sim/SwarmSim";
import { useSimStage } from "@/components/sim/useSimStage";
import { useSwarmDrones } from "@/components/sim/useSwarmDrones";
import { useSwarmLink } from "@/components/sim/useSwarmLink";
import { DEMO_SWARM_ID, type Drone, type Stroke } from "@/lib/types";

const NO_STROKES: Stroke[] = [];

type ViewProps = {
  /** The running game shown; null: no game runs, the demo swarm on standby. */
  live: LiveGameTarget | null;
  games: LiveGameTarget[];
  onPick: (code: string) => void;
  onGames: (swarmId: string, games: AnnouncedGame[]) => void;
};

/**
 * The public sim (/sim): watch only. It finds the running games like the admin sim and flies the drawing of
 * the one shown, but has no emergency stop, operator tab or demo round, sends nothing on the swarm channel
 * and writes no drone_logs. An emergency stop from the host or the admin still lands the drones here.
 */
export function SimViewer() {
  const swarms = useSwarms();
  const games = useRunningGames(swarms.status === "ready" ? swarms.swarms.map((s) => s.id) : null);
  const [picked, setPicked] = useState<string | null>(null);
  const live = games.list.find((g) => g.code === picked) ?? games.list[0] ?? null;
  const held = live?.swarmId ?? DEMO_SWARM_ID;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* The view holds the channel of the swarm it shows; the others are only watched for a running game. */}
      {games.watch
        .filter((id) => id !== held)
        .map((id) => (
          <GameWatcher key={id} swarmId={id} onGames={games.report} />
        ))}
      <SwarmView live={live} games={games.list} onPick={setPicked} onGames={games.report} />
    </div>
  );
}

function SwarmView(props: ViewProps) {
  const swarmId = props.live?.swarmId ?? DEMO_SWARM_ID;
  const loaded = useSwarmDrones(swarmId);
  if (!loaded) {
    return (
      <>
        <TopBar live={props.live} status={null} games={props.games} onPick={props.onPick} />
        <LoadingState label={props.live ? "Loading the swarm of the game…" : "Loading the demo swarm…"} rows={0} className="p-6" />
      </>
    );
  }
  // Another swarm: a fresh sim, with its own drones and channel.
  return <Watch key={swarmId} rows={loaded.drones} {...props} />;
}

function Watch({ rows, live, games, onPick, onGames }: { rows: Drone[] } & ViewProps) {
  const swarmId = rows[0]?.swarm_id ?? live?.swarmId ?? DEMO_SWARM_ID;
  const game = useLiveGame(live?.code ?? null);
  const round = live ? game.round : null;
  // After a refresh no start_round came in yet: the host's Presence already says where the game is played.
  const announced = live?.droneCount
    ? { droneCount: live.droneCount, area: live.area, ceilingHeight: live.ceilingHeight }
    : null;
  const stage = useSimStage(rows, round ?? announced);
  const link = useSwarmLink({ swarmId, drones: rows, stage, watchOnly: true });
  // This view holds swarm:{swarmId}, so it tells the list which games run on it.
  useReportGames(swarmId, link.presence, link.connected, onGames);

  return (
    <>
      <TopBar live={live} status={live ? liveGameStatus(live.code, game) : null} games={games} onPick={onPick} />
      <div className="min-h-0 flex-1">
        <SwarmSim
          drones={rows}
          swarm={link.swarm}
          strokes={live ? game.strokes : NO_STROKES}
          stage={stage}
          turn={live ? game.turn : undefined}
          skin="light"
        />
      </div>
    </>
  );
}

function TopBar({
  live,
  status,
  games,
  onPick,
}: {
  live: LiveGameTarget | null;
  status: string | null;
  games: LiveGameTarget[];
  onPick: (code: string) => void;
}) {
  return (
    <header className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-surface-raised px-4 py-2">
      <h1 className="flex items-center gap-2">
        <span className="text-[22px] leading-7 font-bold tracking-tight whitespace-nowrap text-primary-ui">Drone Draw</span>
        <span className="rounded-pill bg-accent/15 px-2 py-0.5 text-mono-sm font-semibold text-accent-ink">simulator</span>
      </h1>
      <span className="shrink-0 font-mono text-mono-sm text-accent-ink uppercase">
        {live ? `Live · ${live.code}` : "No game running"}
      </span>
      <p role="status" aria-live="polite" className="min-w-0 flex-1 truncate text-ui-sm text-ink-muted">
        {live
          ? status
          : SUPABASE_CONFIGURED
            ? "The drones wait on standby. When a game starts on the host screen, it shows here."
            : "No Realtime (Supabase is not set up): the sim can't follow a game."}
      </p>
      {live && games.length > 1 && (
        <Select
          aria-label="Running game to show"
          value={live.code}
          onChange={(event) => onPick(event.target.value)}
          className="w-auto shrink-0"
        >
          {games.map((g) => (
            <option key={g.code} value={g.code}>
              Game {g.code}
            </option>
          ))}
        </Select>
      )}
    </header>
  );
}
