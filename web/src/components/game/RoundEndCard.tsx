import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { Panel } from "@/components/ui/Panel";
import { Avatar } from "@/components/ui/PlayerChip";
import type { Player, RoundEndMessage, Score } from "@/lib/types";

export type RoundEndReason = RoundEndMessage["reason"];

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

  return (
    <div className="fixed inset-0 z-30 flex items-stretch justify-center bg-sky/80 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center lg:bg-sky/50">
      <Panel
        role="dialog"
        aria-modal="false"
        aria-labelledby="round-end-title"
        className={cn(
          "flex w-full max-w-xl animate-pop-in flex-col gap-4 overflow-y-auto overscroll-contain",
          large && "lg:max-w-3xl",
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

        <table className={cn("w-full table-fixed border-separate border-spacing-y-1.5 text-left", large && "lg:text-[20px]")}>
          <caption className="sr-only">{gameOver ? "Final scores" : "Scores after this round"}</caption>
          <thead>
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
            {rows.map((row, i) => (
              <tr key={row.id} className={cn(row.id === meId ? "bg-yellow" : "bg-paper-sunken", "[&>td]:py-1.5")}>
                <td className="rounded-l-md text-center font-display tabular-nums">{i + 1}</td>
                <td>
                  <span className="flex min-w-0 items-center gap-2">
                    <Avatar name={row.name} className={cn("size-8 shrink-0 text-[13px]", large && "lg:size-10 lg:text-[16px]")} />
                    <span className="truncate font-bold">
                      {row.name}
                      {row.id === meId && <span className="text-ink-muted"> (you)</span>}
                      {row.id === drawerId && <span className="text-[13px] font-extrabold uppercase text-ink-muted"> · drew</span>}
                    </span>
                  </span>
                </td>
                <td className="text-right font-bold tabular-nums">{row.gained > 0 ? `+${row.gained}` : "–"}</td>
                <td className="rounded-r-md pr-2 text-right font-display tabular-nums">{row.total}</td>
              </tr>
            ))}
          </tbody>
        </table>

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
