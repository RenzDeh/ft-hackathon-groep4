"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { ReadOnlyCanvas } from "@/components/canvas/ReadOnlyCanvas";
import { Chat, type ChatLine } from "@/components/game/Chat";
import { GameLayout } from "@/components/game/GameLayout";
import { GameTopBar, WordHint } from "@/components/game/GameTopBar";
import { PlayerList } from "@/components/game/PlayerList";
import { SwarmSim } from "@/components/sim/SwarmSim";
import { Button } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";
import { Avatar } from "@/components/ui/PlayerChip";
import type { DroneLogInput, SwarmDrone } from "@/lib/drone";
import { wordHint } from "@/lib/game";
import type { Drone, GameState, Stroke } from "@/lib/types";
import type { PhoneRound } from "../../play/[code]/round";
import { useDroneProgress } from "./useHostSwarm";

const NO_STROKES: Stroke[] = [];
const ANNOUNCE_MS = 3000;
const WIDE = "(min-width: 1024px)";

function subscribeWide(onChange: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** Big screen (lg and up): room for the sim's toolbar with the drone counts. */
function useWide() {
  return useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => true);
}

export type Announcement = { id: string; playerId: string; points: number };

/**
 * The projector view of a turn: players left, the 3D sim big in the middle, chat right; round, drawer,
 * hint and timer on top; drone status and the emergency stop under the sim. The word itself never shows
 * while the round runs (the whole room looks at this screen), only once the round is over.
 */
export function HostRound({
  game,
  view,
  announcement,
  drones,
  swarm,
  onLog,
  stopped,
  onEmergencyStop,
  onContinue,
  badge,
}: {
  game: GameState;
  /** What the phones were told this turn: chat lines, bubbles and points (built from the host's broadcasts). */
  view: PhoneRound | null;
  announcement: Announcement | null;
  drones: Drone[] | null;
  swarm: SwarmDrone[];
  onLog?: (entry: DroneLogInput) => void;
  stopped: boolean;
  onEmergencyStop: () => void;
  onContinue: () => void;
  badge: ReactNode;
}) {
  const nameOf = (id: string | null | undefined) => game.players.find((p) => p.id === id)?.name ?? "Someone";
  const drawerName = nameOf(game.drawerId);
  const turn = `${game.round}:${game.drawerId}`;
  const flying = game.phase === "drawing" && game.drawingDone && !stopped;
  const progress = useDroneProgress(swarm, flying, turn);
  // Only the finished drawing goes to the drones (mode 1); the same array as long as the drawing stays done.
  const simStrokes = flying ? game.strokes : NO_STROKES;
  const over = game.phase === "round_end" || game.phase === "game_over";
  const wide = useWide();

  const timer =
    game.phase === "choosing_word" && game.chooseEndsAt !== null
      ? { endsAt: game.chooseEndsAt, totalSeconds: game.settings.chooseTimeSeconds }
      : game.phase === "drawing" && game.drawEndsAt !== null
        ? { endsAt: game.drawEndsAt, totalSeconds: game.settings.drawTimeSeconds }
        : null;

  const center =
    game.phase === "choosing_word" ? (
      <span className="font-display text-heading-3 lg:text-heading-2">{drawerName} is choosing a word…</span>
    ) : game.phase === "drawing" ? (
      <span className="flex flex-col items-center">
        <span className="text-label text-ink-muted lg:text-body-lg">{drawerName} is drawing</span>
        {game.word && <WordHint hint={wordHint(game.word)} />}
      </span>
    ) : (
      <span className="font-display text-heading-3 lg:text-heading-2">
        {stopped ? "Emergency stop" : game.phase === "game_over" ? "Game over!" : "Round over"}
      </span>
    );

  const droneStatus = stopped
    ? "Emergency stop: every drone landed"
    : game.phase === "choosing_word"
      ? "Drones on standby"
      : game.phase === "drawing" && !game.drawingDone
        ? "Drawing…"
        : flying && progress.held === 0
          ? "Drones are taking off…"
          : flying && progress.arrived < progress.held
            ? `Drones are flying into position (${progress.arrived}/${progress.held})`
            : flying
              ? "Drawing complete"
              : "Drones are flying back to standby";

  const lines: ChatLine[] = (view?.feed ?? []).map(({ playerId, ...line }) => ({
    ...line,
    name: playerId ? nameOf(playerId) : undefined,
  }));

  const winner = game.phase === "game_over" ? topPlayer(game) : null;

  return (
    <GameLayout
      projector
      topBar={
        <GameTopBar
          round={game.round}
          totalRounds={game.settings.rounds}
          timer={timer}
          center={center}
          badge={<span className="hidden sm:contents">{badge}</span>}
        />
      }
      canvas={
        <div className="relative aspect-[4/3] w-full overflow-hidden lg:aspect-auto lg:h-full rounded-lg border-3 border-ink bg-paper shadow-chunky">
          {drones ? (
            <SwarmSim drones={drones} swarm={swarm} strokes={simStrokes} onLog={onLog} variant="host" menu={wide} interactive />
          ) : (
            <p role="status" className="grid h-full place-items-center text-body-lg text-ink-muted">
              Loading the swarm…
            </p>
          )}

          {/* The phone drawing, small in the corner, so the room sees the lines before the drones fly them. */}
          {game.phase === "drawing" && game.strokes.length > 0 && (
            <div className="pointer-events-none absolute right-2 bottom-2 w-[22%] min-w-20 max-w-64 rounded-md bg-paper p-1 shadow-chunky-sm">
              <ReadOnlyCanvas strokes={game.strokes} label={`${drawerName}'s drawing`} />
              <span className="mt-0.5 hidden text-center text-caption uppercase text-ink-muted sm:block">
                {game.drawingDone ? "Finished drawing" : "Live drawing"}
              </span>
            </div>
          )}

          {game.phase === "choosing_word" && (
            <Notice avatar={drawerName}>{drawerName} is choosing a word…</Notice>
          )}
          {over && (
            <Notice avatar={winner?.name ?? drawerName}>
              {winner ? (
                <>
                  {winner.name} wins with {winner.score} pts!
                </>
              ) : stopped ? (
                "Round stopped, the drones landed"
              ) : (
                <>
                  The word was <span className="capitalize">{game.word || "a secret"}</span>
                </>
              )}
            </Notice>
          )}

          {announcement && game.phase === "drawing" && (
            <Announce key={announcement.id} name={nameOf(announcement.playerId)} points={announcement.points} />
          )}
        </div>
      }
      players={
        <PlayerList
          players={game.players}
          scores={game.scores}
          drawerId={over ? null : game.drawerId}
          guessedIds={game.correctGuessers}
          bubbles={view?.bubbles}
          gains={view?.gains}
          large
        />
      }
      chat={<Chat lines={lines} large />}
      footer={
        <div className="flex items-center gap-3 rounded-lg border-3 border-ink bg-paper px-3 py-2 text-ink shadow-chunky-sm">
          <p role="status" aria-live="polite" className="min-w-0 flex-1 text-label leading-tight lg:text-body-lg lg:leading-tight">
            {droneStatus}
          </p>
          {stopped ? (
            game.phase === "round_end" && (
              <Button variant="primary" onClick={onContinue} className="shrink-0 px-4 text-[16px] sm:px-6 sm:text-[18px]">
                Next round
              </Button>
            )
          ) : (
            game.phase !== "game_over" && (
              <Button
                variant="danger"
                onClick={onEmergencyStop}
                className="shrink-0 px-4 text-[16px] sm:px-6 sm:text-[18px]"
              >
                Emergency stop
              </Button>
            )
          )}
        </div>
      }
    />
  );
}

function topPlayer(game: GameState) {
  const best = [...game.scores].sort((a, b) => b.score - a.score)[0];
  const player = best && game.players.find((p) => p.id === best.playerId);
  return player ? { name: player.name, score: best.score } : null;
}

function Notice({ avatar, children }: { avatar: string; children: ReactNode }) {
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center p-4">
      <p
        role="status"
        className="flex animate-pop-in items-center gap-3 rounded-lg border-3 border-ink bg-paper px-4 py-3 font-display text-heading-3 text-ink shadow-chunky lg:px-6 lg:text-heading-1"
      >
        <Avatar name={avatar} className="animate-bob lg:size-16 lg:text-[26px]" />
        <span>{children}</span>
      </p>
    </div>
  );
}

/** "Abdullah guessed it! +320" over the sim for a few seconds. Never says the word. */
function Announce({ name, points }: { name: string; points: number }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(false), ANNOUNCE_MS);
    return () => clearTimeout(timer);
  }, []);
  if (!visible) return null;
  return (
    <p
      role="status"
      className={cn(
        "pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 animate-pop-in whitespace-nowrap rounded-pill border-3 border-ink bg-lime px-5 py-2",
        "font-display text-heading-3 text-ink shadow-chunky lg:text-heading-1",
      )}
    >
      {name} guessed it! <span className="tabular-nums">+{points}</span>
    </p>
  );
}
