"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ColorPicker } from "@/components/canvas/ColorPicker";
import { DEFAULT_COLOR } from "@/components/canvas/draw";
import { DrawCanvas, type DrawCanvasHandle, type DrawTool, type StrokeChunk } from "@/components/canvas/DrawCanvas";
import { InkBar } from "@/components/canvas/InkBar";
import { Chat, type ChatLine } from "@/components/game/Chat";
import { GameLayout } from "@/components/game/GameLayout";
import { GameTopBar, WordHint } from "@/components/game/GameTopBar";
import { GuessInput } from "@/components/game/GuessInput";
import { PlayerList } from "@/components/game/PlayerList";
import { RoundEndCard } from "@/components/game/RoundEndCard";
import { Button } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";
import { Panel } from "@/components/ui/Panel";
import { Avatar } from "@/components/ui/PlayerChip";
import { Timer } from "@/components/ui/Timer";
import { maxInkLength } from "@/lib/resample";
import { REPEAT_INK, stageFor } from "@/lib/swarm";
import type { GameMessage, Player } from "@/lib/types";
import { nextDrawerId, type PhoneRound } from "./round";

const WORD_BUTTONS = ["primary", "cyan", "pink"] as const;
/** Top bar text: smaller on a phone, so it fits on at most two lines. */
const TOP_TEXT = "font-display text-[19px] leading-6 sm:text-heading-3";

export function PlayerRound({
  round,
  me,
  players,
  badge,
  onPick,
  onStroke,
  onDrawingEdit,
  onGuess,
}: {
  round: PhoneRound;
  me: Player;
  players: Player[];
  badge: ReactNode;
  onPick: (word: string) => void;
  onStroke: (chunk: StrokeChunk) => void;
  onDrawingEdit: (msg: GameMessage) => void;
  onGuess: (text: string) => void;
}) {
  const [color, setColor] = useState<string>(DEFAULT_COLOR);
  const [tool, setTool] = useState<DrawTool>("pen");
  const canvasRef = useRef<DrawCanvasHandle>(null);
  const turnKey = `${round.round}-${round.drawerId}`;
  const [ink, setInk] = useState({ turnKey, used: 0 });
  const [confirmClear, setConfirmClear] = useState(false);
  const inkUsed = ink.turnKey === turnKey ? ink.used : 0;
  const repeat = round.mode === "repeat";
  // The same board as the sim flies (stageFor): full ink = exactly droneCount drones in the air.
  // Repeat: the drones follow the path like a train, so the path can be longer than the drones.
  const maxInk = repeat ? REPEAT_INK : maxInkLength(round.droneCount, stageFor(round).board.size);
  const inkLeft = maxInk > 0 ? Math.max(0, 1 - inkUsed / maxInk) : 0;
  const drawing = round.drawerId === me.id;
  const nameOf = (id: string | undefined) => (id === me.id ? me.name : (players.find((p) => p.id === id)?.name ?? "Someone"));
  const drawerName = drawing ? "You" : nameOf(round.drawerId);
  const canDraw = drawing && round.phase === "drawing";
  const editable = canDraw && !round.drawingDone;
  // Repeat mode is one path: a new path already replaces the old one, Clear removes it. No eraser there.
  const erasing = tool === "eraser" && !repeat;

  /** Erased lines go out like Undo: one stroke_removed per line, so the host, drones and phones follow. */
  function removeStrokes(ids: string[]) {
    for (const strokeId of ids) onDrawingEdit({ type: "stroke_removed", drawerId: me.id, strokeId });
  }

  function pickColor(hex: string) {
    setColor(hex);
    setTool("pen");
  }

  function undo() {
    const strokeId = canvasRef.current?.undo();
    if (strokeId) onDrawingEdit({ type: "stroke_removed", drawerId: me.id, strokeId });
  }

  function clear() {
    setConfirmClear(false);
    canvasRef.current?.clear();
    onDrawingEdit({ type: "canvas_cleared", drawerId: me.id });
  }

  function finish() {
    onDrawingEdit({ type: "drawing_done", drawerId: me.id });
  }

  // Desktop shortcuts: Ctrl+Z (or Cmd+Z) undoes, E switches the eraser on and off, Enter is Done.
  const toggleEraser = () => setTool((current) => (current === "eraser" ? "pen" : "eraser"));
  const shortcuts = useRef({ undo, finish, toggleEraser });
  useEffect(() => {
    shortcuts.current = { undo, finish, toggleEraser };
  });
  useEffect(() => {
    if (!editable || confirmClear) return;
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, button, [contenteditable]")) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        shortcuts.current.undo();
      } else if (event.key === "Enter") {
        event.preventDefault();
        shortcuts.current.finish();
      } else if (event.key.toLowerCase() === "e" && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        shortcuts.current.toggleEraser();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editable, confirmClear]);

  const timer =
    round.phase === "choosing"
      ? { endsAt: round.chooseEndsAt, totalSeconds: round.chooseSeconds }
      : round.phase === "drawing" && round.drawEndsAt !== null
        ? { endsAt: round.drawEndsAt, totalSeconds: round.drawSeconds }
        : null;

  const center =
    round.phase === "choosing" ? (
      <span className={TOP_TEXT}>{drawing ? "Pick a word" : `${drawerName} is choosing a word…`}</span>
    ) : round.phase === "round_end" ? (
      <span className={TOP_TEXT}>
        The word was <span className="capitalize">{round.endWord || "a secret"}</span>
      </span>
    ) : drawing && round.word ? (
      <span className={TOP_TEXT}>
        Draw: <span className="capitalize">{round.word}</span>
      </span>
    ) : (
      <WordHint hint={round.hint ?? ""} />
    );

  const lines: ChatLine[] = round.feed.map(({ playerId, ...line }) => ({
    ...line,
    name: playerId ? nameOf(playerId) : undefined,
  }));

  const iGuessed = round.guessedIds.includes(me.id);
  const guessing = round.phase === "drawing" && !drawing;
  const guessPlaceholder = drawing
    ? "You're drawing"
    : round.phase !== "drawing"
      ? "Wait for the drawing…"
      : iGuessed
        ? "Chat with who got it"
        : "Type your guess";

  const guessArea = (
    <div className="flex flex-col gap-2">
      {iGuessed && round.phase === "drawing" && (
        <p
          role="status"
          className="animate-pop-in rounded-md border-3 border-ink bg-lime px-3 py-1.5 text-center font-display text-[20px] text-ink"
        >
          You got it! +{round.gains[me.id] ?? 0}
        </p>
      )}
      <GuessInput onGuess={onGuess} disabled={!guessing} placeholder={guessPlaceholder} />
    </div>
  );

  // Keep the drawer in the list even if presence hasn't caught up yet.
  const everyone = players.some((p) => p.id === me.id) ? players : [...players, me];

  return (
    <>
      <GameLayout
        focus={canDraw ? "canvas" : "chat"}
        topBar={<GameTopBar round={round.round} totalRounds={round.totalRounds} timer={timer} center={center} badge={badge} />}
        canvas={
          canDraw ? (
            <div className="relative">
              <DrawCanvas
                key={turnKey}
                ref={canvasRef}
                color={color}
                onStroke={onStroke}
                maxInk={maxInk}
                singleStroke={repeat}
                onReplace={removeStrokes}
                tool={erasing ? "eraser" : "pen"}
                onErase={removeStrokes}
                onInkChange={(used) => setInk({ turnKey, used })}
                initialStrokes={round.strokes}
                disabled={!editable}
                label={round.drawingDone ? "Your finished path" : repeat ? "Draw one path" : erasing ? "Tap a line to erase it" : "Draw here"}
              />
              {/* Inside the empty canvas, not under it: an extra line pushes Done behind the players on short phones. */}
              {repeat && editable && inkUsed === 0 && (
                <p className="pointer-events-none absolute inset-x-0 bottom-3 px-3 text-center text-label text-ink-muted">
                  Draw one path, the drones fly it in a loop
                </p>
              )}
            </div>
          ) : (
            // Guessers read the drawing from the drones (or the 3D room), never from their phone.
            <LookUp avatar={nameOf(round.drawerId)}>
              {round.phase === "choosing"
                ? `${drawerName} is choosing a word…`
                : round.phase === "round_end"
                  ? "Round over"
                  : round.drawingDone
                    ? repeat
                      ? "Look up! The drones are flying the path"
                      : "Look up! The drones are drawing it"
                    : `${drawerName} is drawing… get ready to look up!`}
            </LookUp>
          )
        }
        tools={
          canDraw ? (
            round.drawingDone ? (
              <p role="status" className="rounded-pill border-3 border-ink bg-lime px-4 py-2 text-label text-ink shadow-chunky-sm">
                {repeat ? "Done! The drones are flying your path in a loop." : "Done! The drones are flying your drawing."}
              </p>
            ) : (
              <div className="flex w-full max-w-3xl flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center lg:justify-center lg:gap-3">
                <InkBar remaining={inkLeft} droneCount={round.droneCount} className="lg:order-3 lg:w-60" />
                {/* While erasing no color is selected: the swatches go back to drawing. */}
                <ColorPicker value={erasing ? "" : color} onChange={pickColor} className="w-full lg:w-auto" />
                <div className={cn("grid gap-2 lg:flex", repeat ? "grid-cols-3" : "grid-cols-4")}>
                  {!repeat && (
                    <Button
                      variant={erasing ? "cyan" : "secondary"}
                      aria-pressed={erasing}
                      aria-keyshortcuts="E"
                      title="Eraser: tap or drag over a line to remove it (E)"
                      onClick={toggleEraser}
                      className={cn("px-2! sm:px-6!", erasing && "translate-y-[3px] shadow-chunky-sm")}
                    >
                      {/* The word changes too: the state never shows with color alone. */}
                      {erasing ? "Erasing" : "Eraser"}
                    </Button>
                  )}
                  <Button onClick={undo} aria-keyshortcuts="Control+Z" className="px-2! sm:px-6!">
                    Undo
                  </Button>
                  <Button onClick={() => setConfirmClear(true)} className="px-2! sm:px-6!">
                    Clear
                  </Button>
                  <Button variant="primary" onClick={finish} aria-keyshortcuts="Enter" className="px-2! sm:px-6!">
                    Done
                  </Button>
                </div>
              </div>
            )
          ) : null
        }
        players={
          <PlayerList
            players={everyone}
            scores={round.scores}
            drawerId={round.drawerId}
            guessedIds={round.guessedIds}
            meId={me.id}
            bubbles={round.bubbles}
          />
        }
        chat={
          <Chat lines={lines}>
            <div className="hidden lg:block">{guessArea}</div>
          </Chat>
        }
        // The drawer can't guess: on a phone their screen needs the height for the canvas and the tools.
        footer={drawing ? undefined : <div className="lg:hidden">{guessArea}</div>}
        overlay={
          round.phase === "round_end" && (
            <RoundEndCard
              word={round.endWord || null}
              reason={round.endReason}
              gameOver={round.gameOver}
              round={round.round}
              totalRounds={round.totalRounds}
              players={everyone}
              scores={round.scores}
              startScores={round.startScores}
              drawerId={round.drawerId}
              nextDrawerId={nextDrawerId(round)}
              meId={me.id}
            >
              <p role="status">
                {round.gameOver
                  ? "The final scores are coming up…"
                  : round.endReason === "emergency_stop"
                    ? "The host starts the next round once it's safe."
                    : "The next round starts when the drones are back on standby…"}
              </p>
            </RoundEndCard>
          )
        }
      />

      {round.phase === "choosing" && drawing && <WordPicker round={round} onPick={onPick} />}
      {confirmClear && editable && <ConfirmClear onClear={clear} onCancel={() => setConfirmClear(false)} />}
    </>
  );
}

function ConfirmClear({ onClear, onCancel }: { onClear: () => void; onCancel: () => void }) {
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-sky/80 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center">
      <Panel
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="clear-title"
        className="flex w-full max-w-md animate-pop-in flex-col gap-4"
        onKeyDown={(event) => event.key === "Escape" && onCancel()}
      >
        <h2 id="clear-title" className="font-display text-heading-2">
          Clear your drawing?
        </h2>
        <p className="text-body text-ink-muted">Everything goes and you get all your ink back.</p>
        <div className="grid grid-cols-2 gap-3">
          <Button onClick={onCancel} autoFocus>
            Keep drawing
          </Button>
          <Button variant="danger" onClick={onClear}>
            Clear
          </Button>
        </div>
      </Panel>
    </div>
  );
}

/** Takes the canvas's place for guessers. Fills its area; with little room the avatar makes way for the text. */
function LookUp({ avatar, children }: { avatar: string; children: ReactNode }) {
  return (
    <div className="grid size-full place-items-center overflow-hidden rounded-lg border-3 border-ink bg-paper p-3 text-ink shadow-chunky [container-type:size] sm:p-4">
      <p
        role="status"
        className="flex animate-pop-in flex-col items-center gap-2 text-center font-display text-[20px] leading-6 sm:gap-3 sm:text-heading-2 [@container(max-height:150px)]:text-[18px]"
      >
        <Avatar
          name={avatar}
          className="size-14 animate-bob text-[21px] sm:size-20 sm:text-[30px] [@container(max-height:150px)]:hidden"
        />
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
