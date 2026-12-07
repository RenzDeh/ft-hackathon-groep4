"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { Panel } from "@/components/ui/Panel";
import { Avatar } from "@/components/ui/PlayerChip";
import type { Player, RoundEndMessage, Score } from "@/lib/types";

export type RoundEndReason = RoundEndMessage["reason"];

/** On the projector, past this many players the scores split into two columns. */
const TWO_COLUMNS_FROM = 8;

const REASONS: Record<RoundEndReason, string> = {
  time_up: "Time's up!",
  all_guessed: "Everyone guessed it!",
  drawer_left: "The drawer left",
  emergency_stop: "Emergency stop",
};

/**
 * Between two turns, on the host and on every phone: the word, why the round ended, the points of this round
 * and the scoreboard. Desktop: a card over the game screen, players and chat still visible around it.
 * Mobile: a card over the whole screen.
 */
export function RoundEndCard({
  word,
  reason,
  gameOver,
  round,
  totalRounds,
  players,
  scores,
  startScores,
  drawerId,
  nextDrawerId = null,
  meId,
  large = false,
  children,
}: {
  word: string | null;
  reason: RoundEndReason | null;
  gameOver: boolean;
  round: number;
  totalRounds: number;
  players: Player[];
  scores: Score[];
  /** Scores at the start of the turn; the difference is "this round". */
  startScores: Score[];
  drawerId: string | null;
  /** Who draws next ("You're up next" on their phone); null after the last turn. */
  nextDrawerId?: string | null;
  meId?: string;
  /** Projector size. */
  large?: boolean;
  /** Status under the table: drones returning, next round, … */
  children?: ReactNode;
}) {
  const scoreOf = (list: Score[], id: string) => list.find((s) => s.playerId === id)?.score ?? 0;
  const rows = players
    .map((p) => ({ ...p, total: scoreOf(scores, p.id), gained: scoreOf(scores, p.id) - scoreOf(startScores, p.id) }))
    .sort((a, b) => b.total - a.total);
  const mine = meId ? rows.find((r) => r.id === meId) : undefined;
  const next = gameOver ? undefined : players.find((p) => p.id === nextDrawerId);
  const meNext = next !== undefined && next.id === meId;
  const twoColumns = large && rows.length > TWO_COLUMNS_FROM;
  const half = Math.ceil(rows.length / 2);
  const parts = twoColumns ? [rows.slice(0, half), rows.slice(half)] : [rows];

  // With many players your own row can be far down the list: scroll it into view once.
  const mineRef = useRef<HTMLTableRowElement | null>(null);
  useEffect(() => {
    mineRef.current?.scrollIntoView({ block: "nearest" });
  }, []);

  return (
    <div className="fixed inset-0 z-30 flex items-stretch justify-center bg-sky/80 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center lg:bg-sky/50">
      <Panel
        role="dialog"
        aria-modal="false"
        aria-labelledby="round-end-title"
        className={cn(
          "flex max-h-full w-full max-w-xl animate-pop-in flex-col gap-4 overflow-y-auto overscroll-contain",
          large && (twoColumns ? "lg:max-w-6xl" : "lg:max-w-3xl"),
        )}
      >
        {reason === "emergency_stop" && (
          <p
            role="alert"
            className={cn(
              "rounded-md border-3 border-ink bg-danger px-4 py-2 text-center font-display text-[20px] text-ink shadow-chunky-sm",
              large && "lg:text-heading-3",
            )}
          >
            Emergency stop: all drones are landing
          </p>
        )}

        <div className="flex flex-col items-center gap-1 text-center">
          <span className={cn("text-caption uppercase text-ink-muted tabular-nums", large && "lg:text-body")}>
            {gameOver ? "Game over" : `Round ${round} of ${totalRounds}`}
            {reason && ` · ${REASONS[reason]}`}
          </span>
          <h2 id="round-end-title" className={cn("font-display text-heading-2", large && "lg:text-heading-1")}>
            {word ? "The word was" : gameOver ? "Game over!" : "Round over"}
          </h2>
          {word && (
            <p
              className={cn(
                "rounded-md border-3 border-ink bg-yellow px-5 py-1 font-display text-heading-1 capitalize shadow-chunky",
                large && "lg:text-display-lg",
              )}
            >
              {word}
            </p>
          )}
          {mine && (
            <p role="status" className="mt-1 text-body-lg">
              {mine.id === drawerId ? "You drew" : "You got"}{" "}
              <b className="tabular-nums">{mine.gained > 0 ? `+${mine.gained}` : "no"} points</b>
              {mine.gained > 0 ? "!" : " this round"}
            </p>
          )}
        </div>

        {/* Only the scores scroll: the word above and the status below stay in view, also with 50 players. */}
        <div
          className={cn(
            "-mx-1 min-h-28 shrink overflow-y-auto overscroll-contain px-1",
            twoColumns && "lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-8",
          )}
        >
          {parts.map((part, p) => (
            <table
              key={p}
              className={cn("w-full table-fixed border-separate border-spacing-y-1.5 text-left", large && "lg:text-[20px]")}
            >
              <caption className="sr-only">
                {gameOver ? "Final scores" : "Scores after this round"}
                {parts.length > 1 && ` (part ${p + 1} of ${parts.length})`}
              </caption>
              {/* The second half only needs its own header when it stands next to the first. */}
              <thead className={cn(p > 0 && "hidden lg:table-header-group")}>
                <tr className="text-caption uppercase text-ink-muted">
                  <th scope="col" className="w-8 text-center">
                    #
                  </th>
                  <th scope="col">Player</th>
                  <th scope="col" className={cn("w-16 text-right sm:w-24", large && "lg:w-32")}>
                    This round
                  </th>
                  <th scope="col" className={cn("w-16 pr-2 pl-3 text-right sm:w-20", large && "lg:w-28")}>
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {part.map((row, i) => (
                  <tr
                    key={row.id}
                    ref={row.id === meId ? mineRef : undefined}
                    className={cn(row.id === meId ? "bg-yellow" : "bg-paper-sunken", "[&>td]:py-1.5")}
                  >
                    <td className="rounded-l-md text-center font-display tabular-nums">{p * half + i + 1}</td>
                    <td>
                      <span className="flex min-w-0 items-center">
                        <Avatar name={row.name} className={cn("mr-2 size-8 shrink-0 text-[13px]", large && "lg:size-10 lg:text-[16px]")} />
                        {/* Long names get cut off, "(you)" and "drew" never do. */}
                        <span className="truncate font-bold">{row.name}</span>
                        {row.id === meId && <span className="shrink-0 whitespace-pre font-bold text-ink-muted"> (you)</span>}
                        {row.id === drawerId && (
                          <span className="shrink-0 whitespace-pre text-[13px] font-extrabold uppercase text-ink-muted"> · drew</span>
                        )}
                      </span>
                    </td>
                    <td className="text-right font-bold tabular-nums">{row.gained > 0 ? `+${row.gained}` : "–"}</td>
                    <td className="rounded-r-md pr-2 text-right font-display tabular-nums">{row.total}</td>
                  </tr>
            ))}
          </tbody>
        </table>
          ))}
        </div>

        {next && (
          <p
            className={cn(
              "flex items-center justify-center gap-2 text-center",
              meNext
                ? "animate-pop-in rounded-md border-3 border-ink bg-lime px-4 py-2 font-display text-heading-3 shadow-chunky-sm"
                : "text-body-lg",
              large && "lg:text-heading-3",
            )}
          >
            {meNext ? (
              "You're up next! Get ready to draw"
            ) : (
              <>
                <Avatar name={next.name} className="size-8 shrink-0 text-[13px]" />
                <span>
                  Up next: <b>{next.name}</b>
                </span>
              </>
            )}
          </p>
        )}

        {children && <div className={cn("text-center text-body text-ink-muted", large && "lg:text-body-lg")}>{children}</div>}
      </Panel>
    </div>
  );
}
