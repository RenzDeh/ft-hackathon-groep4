"use client";

import type { ReactNode } from "react";
import { ScoreList, joinNames, ordinal, rankPlayers } from "@/components/game/FinalScores";
import { Panel } from "@/components/ui/Panel";
import { Avatar } from "@/components/ui/PlayerChip";
import type { Player, Score } from "@/lib/types";

/**
 * The phone after the last round: your place on top, everyone below, then "Waiting for the host…". The phone
 * follows by itself when the host plays again (the next start_round opens round 1).
 */
export function PlayerGameOver({
  me,
  players,
  scores,
  badge,
  waiting,
}: {
  me: Player;
  players: Player[];
  scores: Score[];
  badge: ReactNode;
  /** What the phone is waiting for, with its own dots. */
  waiting: ReactNode;
}) {
  const everyone = players.some((p) => p.id === me.id) ? players : [...players, me];
  const rows = rankPlayers(everyone, scores);
  const mine = rows.find((row) => row.id === me.id);
  const tied = mine ? rows.filter((row) => row.rank === mine.rank).length > 1 : false;
  const winners = rows.filter((row) => row.rank === 1);
  const won = mine?.rank === 1;

  return (
    <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col gap-5 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] sm:py-10">
      <div className="flex items-center justify-between gap-3">
        <span className="text-caption uppercase text-on-sky-muted">Game over</span>
        {badge}
      </div>

      <Panel className="flex animate-pop-in flex-col items-center gap-3 text-center">
        <Avatar name={me.name} className={won ? "size-20 animate-bob text-[30px]" : "size-16 text-[24px]"} />
        {mine ? (
          <>
            <h1 className="font-display text-heading-1">
              {won ? (tied ? "You tied for 1st!" : "You won!") : `${tied ? "Tied for " : ""}${ordinal(mine.rank)} place`}
            </h1>
            <p role="status" className="text-body-lg">
              You finished {tied ? "tied for " : ""}
              <b>{ordinal(mine.rank)}</b> with <b className="tabular-nums">{mine.score}</b> points
            </p>
          </>
        ) : (
          <h1 className="font-display text-heading-1">Game over!</h1>
        )}
        {winners.length > 0 && !won && (
          <p className="text-body text-ink-muted">
            {winners.length > 1 ? "Winners" : "Winner"}: <b className="text-ink">{joinNames(winners.map((w) => w.name), 3)}</b>
          </p>
        )}
      </Panel>

      <Panel as="section" aria-labelledby="final-title" className="flex flex-col gap-3">
        <h2 id="final-title" className="font-display text-heading-3">
          Final scores
        </h2>
        <ScoreList rows={rows} meId={me.id} label="Final scores" />
      </Panel>

      <p role="status" className="mt-auto flex items-center justify-center gap-3 text-body text-on-sky-muted">
        {waiting}
      </p>
    </main>
  );
}
