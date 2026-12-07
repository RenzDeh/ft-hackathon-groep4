"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Chat, type ChatLine } from "@/components/game/Chat";
import { GameLayout } from "@/components/game/GameLayout";
import { GameTopBar } from "@/components/game/GameTopBar";
import { PlayerList } from "@/components/game/PlayerList";
import { RoundEndCard } from "@/components/game/RoundEndCard";
import { Button } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";
import { Avatar } from "@/components/ui/PlayerChip";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { guesserIds, wordHint } from "@/lib/game";
import type { GameState } from "@/lib/types";
import type { PhoneRound } from "../../play/[code]/round";
import type { RoomProgress } from "./roomLink";

const ANNOUNCE_MS = 3000;

export type Announcement = { id: string; playerId: string; points: number };

export type RoomInfo = { open: boolean; progress: RoomProgress; href: string };

/**
 * The host screen during a turn. The drawing itself is never on it: the room reads it from the drones (the
 * real ones, or the 3D sim on the room page as a stand-in). Players left, chat right, and in the middle, big
 * enough for the back of the room: who draws, the hint, the timer and what the drones are doing.
 */
export function HostRound({
  game,
  view,
  announcement,
  room,
  stopped,
  returnNotice,
  drawerAway = false,
  onEmergencyStop,
  onContinue,
  badge,
}: {
  game: GameState;
  /** What the phones were told this turn: chat lines, bubbles and points (built from the host's broadcasts). */
  view: PhoneRound | null;
  announcement: Announcement | null;
  /** The room page with the 3D sim, if it is open. */
  room: RoomInfo;
  stopped: boolean;
  /** The last round started before every drone was back. */
  returnNotice: string | null;
  /** The drawer's phone is gone; the turn ends soon unless it comes back. */
  drawerAway?: boolean;
  onEmergencyStop: () => void;
  onContinue: () => void;
  badge: ReactNode;
}) {
  const nameOf = (id: string | null | undefined) => game.players.find((p) => p.id === id)?.name ?? "Someone";
  const drawerName = nameOf(game.drawerId);
  const over = game.phase === "round_end" || game.phase === "game_over";
  const flying = game.phase === "drawing" && game.drawingDone && !stopped;
  const repeat = game.settings.mode === "repeat";
  const { progress } = room;

  const timer =
    game.phase === "choosing_word" && game.chooseEndsAt !== null
      ? { endsAt: game.chooseEndsAt, totalSeconds: game.settings.chooseTimeSeconds }
      : game.phase === "drawing" && game.drawEndsAt !== null
        ? { endsAt: game.drawEndsAt, totalSeconds: game.settings.drawTimeSeconds }
        : null;

  const headline =
    game.phase === "choosing_word"
      ? `${drawerName} is choosing a word…`
      : game.phase === "drawing"
        ? `${drawerName} is drawing`
        : stopped
          ? "Emergency stop"
          : game.phase === "game_over"
            ? "Game over!"
            : "Round over";

  // Counts only come from the room page (sim); real drones send no telemetry to the host yet.
  const droneStatus = stopped
    ? "Emergency stop: all drones are landing"
    : game.phase === "choosing_word"
      ? (returnNotice ?? "Drones on standby")
      : game.phase === "drawing" && !game.drawingDone
        ? (repeat ? "Drawing one path… the drones take off when it's done" : "Drawing… the drones take off when it's done")
        : flying && !room.open
          ? (repeat ? "Drones are flying the path. Look up!" : "The drones are flying the drawing. Look up!")
          : flying && progress.held === 0
            ? "Drones are taking off…"
            : flying && progress.arrived < progress.held
              ? `Drones are flying into position (${progress.arrived}/${progress.held})`
              : flying
                ? (repeat ? "Drones are flying the path" : "Drawing complete. Look up!")
                : progress.away > 0
                  ? `Drones returning to standby… (${progress.returning - progress.away}/${progress.returning})`
                  : game.phase === "round_end"
                    ? room.open
                      ? "Every drone is on standby, the next round starts soon"
                      : "Drones returning to standby…"
                    : "Drones on standby";

  // Progress bar while the drones fly into position; text above says the same in words.
  const share = flying && room.open ? (progress.held > 0 ? progress.arrived / progress.held : 0) : null;

  const lines: ChatLine[] = (view?.feed ?? []).map(({ playerId, ...line }) => ({
    ...line,
    name: playerId ? nameOf(playerId) : undefined,
  }));

  const stopButton = (
    <Button
      variant="danger"
      onClick={onEmergencyStop}
      aria-keyshortcuts="Space"
      title="Emergency stop: land every drone (Space)"
      className="shrink-0 px-4 text-[16px] sm:px-6 sm:text-[18px]"
    >
      Emergency stop
    </Button>
  );
  const continueButton = (
    <Button variant="primary" onClick={onContinue} className="shrink-0 px-4 text-[16px] sm:px-6 sm:text-[18px]">
      Next round
    </Button>
  );

  return (
    <GameLayout
      projector
      topBar={
        <GameTopBar
          round={game.round}
          totalRounds={game.settings.rounds}
          timer={timer}
          center={<span className="font-display text-heading-3">{repeat && "Repeat · "}{game.phase === "drawing" ? "Look up at the drones!" : headline}</span>}
          badge={<span className="hidden sm:contents">{badge}</span>}
        />
      }
      canvas={
        <section
          aria-label="Turn"
          className="relative flex size-full flex-col items-center justify-center-safe overflow-y-auto gap-4 rounded-lg border-3 border-ink bg-paper px-4 py-6 text-center text-ink shadow-chunky sm:gap-6 lg:py-10"
        >
          {game.drawerId && (
            <Avatar name={drawerName} className="size-20 animate-bob text-[32px] lg:size-32 lg:text-[52px]" />
          )}
          <h1 className="max-w-full font-display text-heading-2 break-words lg:text-display-lg">{headline}</h1>

          {drawerAway && (
            <p
              role="status"
              className="max-w-full rounded-md border-3 border-ink bg-warning px-4 py-2 text-body-lg text-ink shadow-chunky-sm"
            >
              {drawerName} lost connection. Waiting a few seconds, then the next player draws.
            </p>
          )}

          {game.phase === "drawing" && game.word && (
            <p className="max-w-full rounded-md border-3 border-ink bg-paper-sunken px-4 py-2 lg:px-6">
              <span className="sr-only">{game.word.length} letters</span>
              <span
                aria-hidden
                className="font-display text-[clamp(24px,3.6vw,72px)] leading-tight tracking-[0.12em] whitespace-pre"
              >
                {wordHint(game.word)}
              </span>
            </p>
          )}

          {game.phase === "drawing" && (
            <p className="text-body-lg tabular-nums">
              {game.correctGuessers.length} of {guesserIds(game).length} guessed it
            </p>
          )}

          {share !== null && (
            <div
              role="progressbar"
              aria-label="Drones in position"
              aria-valuemin={0}
              aria-valuemax={progress.held}
              aria-valuenow={progress.arrived}
              className="h-5 w-full max-w-xl overflow-hidden rounded-pill border-3 border-ink bg-paper-sunken"
            >
              <div className="h-full bg-lime transition-[width] duration-500" style={{ width: `${Math.round(share * 100)}%` }} />
            </div>
          )}

          {announcement && game.phase === "drawing" && (
            <Announce key={announcement.id} name={nameOf(announcement.playerId)} points={announcement.points} />
          )}
        </section>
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
          <RoomLink room={room} />
          {stopped ? game.phase === "round_end" && continueButton : !over && stopButton}
        </div>
      }
      overlay={
        over && (
          <RoundEndCard
            word={game.word}
            reason={view?.endReason ?? null}
            gameOver={game.phase === "game_over"}
            round={game.round}
            totalRounds={game.settings.rounds}
            players={game.players}
            scores={game.scores}
            startScores={view?.startScores ?? []}
            drawerId={game.drawerId}
            nextDrawerId={upNext(game)}
            large
          >
            {/* The card covers the footer, so the drone status and the emergency stop move into it. */}
            <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
              <p role="status" aria-live="polite">
                {droneStatus}
              </p>
              {stopped ? game.phase === "round_end" && continueButton : progress.away > 0 && stopButton}
            </div>
          </RoundEndCard>
        )
      }
    />
  );
}

/** The drawer after this turn, the same pick as `nextTurn`; null once the game is over. */
function upNext(game: GameState): string | null {
  if (game.phase !== "round_end" || game.drawerOrder.length < 2) return null;
  const index = game.drawerOrder.indexOf(game.drawerId ?? "");
  return game.drawerOrder[(index + 1) % game.drawerOrder.length] ?? null;
}

/** Opens the 3D sim in its own window: the stand-in for the real room, for a second screen. */
function RoomLink({ room }: { room: RoomInfo }) {
  if (room.open) {
    return (
      <span className="hidden sm:block">
        <StatusBadge tone="success">3D room open</StatusBadge>
      </span>
    );
  }
  return (
    <a
      href={room.href}
      target="dronedraw-room"
      className="hidden shrink-0 text-label underline underline-offset-4 hover:text-ink-muted sm:inline"
    >
      Open the 3D room
    </a>
  );
}

/** "Abdullah guessed it! +320" for a few seconds. Never says the word. */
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
