"use client";

import type { ReactNode } from "react";
import { Podium, ScoreList, joinNames, rankPlayers } from "@/components/game/FinalScores";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { MIN_PLAYERS } from "@/lib/game";
import type { GameState } from "@/lib/types";

/**
 * The projector after the last round: "Winner: …" big, the podium with the top 3, the rest below, and the host
 * picks what's next. Play again keeps the players and settings; Change game mode goes back to the setup.
 */
export function HostGameOver({
  game,
  onlineCount,
  starting,
  onPlayAgain,
  onChangeMode,
  badge,
}: {
  game: GameState;
  /** Players whose phone is still in the game: they play the next one. */
  onlineCount: number;
  starting: boolean;
  onPlayAgain: () => void;
  onChangeMode: () => void;
  badge: ReactNode;
}) {
  const rows = rankPlayers(game.players, game.scores);
  const winners = rows.filter((row) => row.rank === 1);
  const rest = rows.slice(3);
  const missing = Math.max(0, MIN_PLAYERS - onlineCount);

  const buttons = (
    <>
      <Button variant="secondary" size="lg" onClick={onChangeMode} className="flex-1 px-3 text-[18px] leading-6 lg:flex-none lg:px-8 lg:text-[24px]">
        Change game mode
      </Button>
      <Button
        variant="primary"
        size="lg"
        onClick={onPlayAgain}
        disabled={missing > 0 || starting}
        className="flex-1 px-3 text-[18px] leading-6 lg:flex-none lg:px-8 lg:text-[24px]"
      >
        {starting ? "Starting…" : missing > 0 ? `Waiting for ${missing} more ${missing === 1 ? "player" : "players"}` : "Play again"}
      </Button>
    </>
  );

  return (
    <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-6 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-40 sm:px-10 lg:gap-8 lg:py-10">
      <div className="flex items-center justify-between gap-4">
        <span className="text-caption uppercase text-on-sky-muted lg:text-body">
          Game over · {game.settings.rounds} {game.settings.rounds === 1 ? "round" : "rounds"}
        </span>
        {badge}
      </div>

      <header className="flex flex-col items-center gap-2 text-center">
        <h1 className="animate-pop-in font-display text-heading-1 text-yellow [paint-order:stroke_fill] [text-shadow:0_6px_0_var(--ink)] [-webkit-text-stroke:8px_var(--ink)] sm:text-display-lg lg:text-display-xl lg:[-webkit-text-stroke:12px_var(--ink)]">
          {winners.length === 0 ? "Game over!" : `${winners.length > 1 ? "Winners" : "Winner"}: ${joinNames(winners.map((w) => w.name))}`}
        </h1>
        {winners[0] && (
          <p className="text-body-lg text-on-sky-muted lg:text-heading-3">
            with <b className="text-on-sky tabular-nums">{winners[0].score}</b> points
          </p>
        )}
      </header>

      <div className="grid flex-1 items-end gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-10">
        <section aria-label="Top 3" className="pt-2">
          <Podium rows={rows} large />
        </section>

        {rest.length > 0 && (
          <Panel as="section" aria-labelledby="rest-title" className="flex flex-col gap-3 self-stretch lg:self-end">
            <h2 id="rest-title" className="font-display text-heading-3 lg:text-heading-2">
              The rest
            </h2>
            <ScoreList rows={rest} large label="Other places" />
          </Panel>
        )}
      </div>

      {/* Desktop: bottom right. Mobile: fixed to the bottom of the screen. */}
      <div className="hidden justify-end gap-4 lg:flex">{buttons}</div>
      <div className="fixed inset-x-0 bottom-0 z-20 flex gap-3 border-t-3 border-ink bg-sky-raised px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
        {buttons}
      </div>
    </main>
  );
}
