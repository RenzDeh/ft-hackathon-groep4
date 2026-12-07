"use client";

import { useEffect, useState } from "react";
import { cn } from "@/components/ui/cn";
import { Avatar } from "@/components/ui/PlayerChip";
import type { Player, Score } from "@/lib/types";

const BUBBLE_MS = 3000;
/** Past this many players the rows get tighter, so 18 still fit on the projector without scrolling. */
const DENSE_FROM = 8;

/** Players ranked by score, like skribbl.io. Drawing and guessed are shown with a word, not only a color. */
export function PlayerList({
  players,
  scores,
  drawerId,
  guessedIds = [],
  meId,
  bubbles = {},
  gains = {},
  large = false,
  className,
}: {
  players: Player[];
  scores: Score[];
  drawerId: string | null;
  guessedIds?: string[];
  meId?: string;
  /** Last thing each player said; shows ±3 s as a speech bubble next to the name. */
  bubbles?: Record<string, { id: string; text: string }>;
  /** Points each player got this round, shown as "+120" next to the score. */
  gains?: Record<string, number>;
  /** Projector size: readable from the back of the room. */
  large?: boolean;
  className?: string;
}) {
  const scoreOf = (id: string) => scores.find((s) => s.playerId === id)?.score ?? 0;
  const ranked = [...players].sort((a, b) => scoreOf(b.id) - scoreOf(a.id));
  const dense = players.length > DENSE_FROM;

  return (
    <ol aria-label="Players" className={cn("flex flex-col", dense ? "gap-1" : "gap-1.5", className)}>
      {ranked.map((player, i) => {
        const drawing = player.id === drawerId;
        const guessed = guessedIds.includes(player.id);
        return (
          <li
            key={player.id}
            className={cn(
              "relative flex items-center gap-2 rounded-md border-2 border-ink px-2 text-ink",
              dense ? "py-0.5" : "py-1.5",
              drawing ? "bg-yellow" : guessed ? "bg-lime" : "bg-paper",
            )}
          >
            <span className="w-5 shrink-0 text-center font-display text-[15px] tabular-nums">{i + 1}</span>
            <Avatar
              name={player.name}
              className={cn(
                dense ? "size-6! border-[1.5px]! text-[10px]!" : "size-8 text-[13px]",
                large && (dense ? "lg:size-8! lg:text-[13px]!" : "lg:size-11 lg:text-[18px]"),
                drawing && "animate-bob",
              )}
            />
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
              {/* Long names get cut off, "(you)" and the status words never do. */}
              <span className={cn("flex min-w-0 text-label", large && (dense ? "lg:text-[19px] lg:leading-6" : "lg:text-[22px] lg:leading-7"))}>
                <span className="truncate">{player.name}</span>
                {player.id === meId && <span className="shrink-0 whitespace-pre text-ink-muted"> (you)</span>}
              </span>
              <span
                className={cn(
                  "truncate font-bold text-ink-muted tabular-nums",
                  dense ? "text-[12px]" : "text-[13px]",
                  large && (dense ? "lg:text-[15px]" : "lg:text-[17px]"),
                )}
              >
                {drawing && <span className="font-extrabold uppercase text-ink">Drawing · </span>}
                {guessed && <span className="font-extrabold uppercase text-ink">Guessed · </span>}
                {scoreOf(player.id)} pts
                {gains[player.id] ? <span className="font-extrabold text-ink"> +{gains[player.id]}</span> : null}
              </span>
            </span>
            {bubbles[player.id] && <Bubble key={bubbles[player.id].id} text={bubbles[player.id].text} />}
          </li>
        );
      })}
    </ol>
  );
}

function Bubble({ text }: { text: string }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(false), BUBBLE_MS);
    return () => clearTimeout(timer);
  }, []);
  if (!visible) return null;
  return (
    <span
      aria-hidden
      className="absolute top-1/2 right-1.5 max-w-[55%] -translate-y-1/2 animate-pop-in truncate rounded-md border-2 border-ink bg-paper px-2 py-0.5 text-[13px] font-bold shadow-chunky-sm"
    >
      {text}
    </span>
  );
}
