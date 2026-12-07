"use client";

import { useState, type ReactNode } from "react";
import { ColorPicker } from "@/components/canvas/ColorPicker";
import { DEFAULT_COLOR } from "@/components/canvas/draw";
import { DrawCanvas, type StrokeChunk } from "@/components/canvas/DrawCanvas";
import { ReadOnlyCanvas } from "@/components/canvas/ReadOnlyCanvas";
import { Chat, type ChatLine } from "@/components/game/Chat";
import { GameLayout } from "@/components/game/GameLayout";
import { GameTopBar, WordHint } from "@/components/game/GameTopBar";
import { PlayerList } from "@/components/game/PlayerList";
import { Button } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";
import { Panel } from "@/components/ui/Panel";
import { Avatar } from "@/components/ui/PlayerChip";
import { Timer } from "@/components/ui/Timer";
import type { Player } from "@/lib/types";
import type { PhoneRound } from "./round";

const WORD_BUTTONS = ["primary", "cyan", "pink"] as const;

export function PlayerRound({
  round,
  me,
  players,
  badge,
  onPick,
  onStroke,
}: {
  round: PhoneRound;
  me: Player;
  players: Player[];
  badge: ReactNode;
  onPick: (word: string) => void;
  onStroke: (chunk: StrokeChunk) => void;
}) {
  const [color, setColor] = useState<string>(DEFAULT_COLOR);
  const drawing = round.drawerId === me.id;
  const nameOf = (id: string | undefined) => (id === me.id ? me.name : (players.find((p) => p.id === id)?.name ?? "Someone"));
  const drawerName = drawing ? "You" : nameOf(round.drawerId);
  const canDraw = drawing && round.phase === "drawing";

  const timer =
    round.phase === "choosing"
      ? { endsAt: round.chooseEndsAt, totalSeconds: round.chooseSeconds }
      : round.phase === "drawing" && round.drawEndsAt !== null
        ? { endsAt: round.drawEndsAt, totalSeconds: round.drawSeconds }
        : null;

  const center =
    round.phase === "choosing" ? (
      <span className="font-display text-heading-3">{drawing ? "Pick a word" : `${drawerName} is choosing a word…`}</span>
    ) : round.phase === "round_end" ? (
      <span className="font-display text-heading-3">
        The word was <span className="capitalize">{round.endWord || "a secret"}</span>
      </span>
    ) : drawing && round.word ? (
      <span className="font-display text-heading-3">
        Draw: <span className="capitalize">{round.word}</span>
      </span>
    ) : (
      <WordHint hint={round.hint ?? ""} />
    );

  const lines: ChatLine[] = round.feed.map(({ playerId, ...line }) => ({
    ...line,
    name: playerId ? nameOf(playerId) : undefined,
  }));

  // Keep the drawer in the list even if presence hasn't caught up yet.
  const everyone = players.some((p) => p.id === me.id) ? players : [...players, me];

  return (
    <>
      <GameLayout
        topBar={<GameTopBar round={round.round} totalRounds={round.totalRounds} timer={timer} center={center} badge={badge} />}
        canvas={
          canDraw ? (
            <DrawCanvas key={round.round + round.drawerId} color={color} onStroke={onStroke} label="Draw here" />
          ) : (
            <ReadOnlyCanvas strokes={round.strokes} label={`${drawerName}'s drawing`}>
              {round.phase === "choosing" && !drawing && (
                <CanvasNotice avatar={drawerName}>{drawerName} is choosing a word…</CanvasNotice>
              )}
              {round.phase === "round_end" && (
                <CanvasNotice avatar={nameOf(round.drawerId)}>
                  The word was <span className="capitalize">{round.endWord || "a secret"}</span>
                </CanvasNotice>
              )}
            </ReadOnlyCanvas>
          )
        }
        tools={canDraw ? <ColorPicker value={color} onChange={setColor} className="w-full max-w-md" /> : null}
        players={
          <PlayerList
            players={everyone}
            scores={round.scores}
            drawerId={round.drawerId}
            guessedIds={round.guessedIds}
            meId={me.id}
          />
        }
        chat={<Chat lines={lines} />}
      />

      {round.phase === "choosing" && drawing && <WordPicker round={round} onPick={onPick} />}
    </>
  );
}

function CanvasNotice({ avatar, children }: { avatar: string; children: ReactNode }) {
  return (
    <div className="absolute inset-0 grid place-items-center p-4">
      <p
        role="status"
        className="flex animate-pop-in items-center gap-3 rounded-lg border-3 border-ink bg-paper px-4 py-3 font-display text-heading-3 text-ink shadow-chunky"
      >
        <Avatar name={avatar} className="animate-bob" />
        <span>{children}</span>
      </p>
    </div>
  );
}

/** Overlay over the game screen; only the drawer gets it. */
function WordPicker({ round, onPick }: { round: PhoneRound; onPick: (word: string) => void }) {
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-sky/80 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-8">
      <Panel
        role="dialog"
        aria-modal="true"
        aria-labelledby="pick-title"
        className="flex w-full max-w-3xl animate-pop-in flex-col gap-5"
      >
        {round.word ? (
          <div className="flex flex-col items-center gap-3 text-center">
            <span className="text-caption uppercase text-ink-muted">Your word</span>
            <h1
              id="pick-title"
              className="rounded-md border-3 border-ink bg-yellow px-5 py-2 font-display text-heading-1 capitalize shadow-chunky"
            >
              {round.word}
            </h1>
            <p role="status" className="text-body text-ink-muted">
              Get ready to draw…
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <span className="text-caption uppercase text-ink-muted">Your turn</span>
                <h1 id="pick-title" className="font-display text-heading-1">
                  Pick a word
                </h1>
                <p className="text-body text-ink-muted">Only you can see these.</p>
              </div>
              <Timer endsAt={round.chooseEndsAt} totalSeconds={round.chooseSeconds} className="shrink-0" />
            </div>
            {round.wordOptions.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
                {round.wordOptions.map((word, i) => (
                  <Button
                    key={word}
                    variant={WORD_BUTTONS[i % WORD_BUTTONS.length]}
                    size="lg"
                    block
                    onClick={() => onPick(word)}
                    className={cn("animate-pop-in capitalize sm:min-h-32", i % 2 === 0 ? "sm:-rotate-1" : "sm:rotate-1")}
                    style={{ animationDelay: `${i * 90}ms` }}
                  >
                    {word}
                  </Button>
                ))}
              </div>
            ) : (
              <p role="status" className="text-body text-ink-muted">
                Getting your words…
              </p>
            )}
            <p className="text-body text-ink-muted">No pick in time? We pick one for you.</p>
          </>
        )}
      </Panel>
    </div>
  );
}
