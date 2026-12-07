import { cn } from "@/components/ui/cn";
import { Avatar } from "@/components/ui/PlayerChip";
import type { Player, Score } from "@/lib/types";

/** Players ranked by score, like skribbl.io. Drawing and guessed are shown with a word, not only a color. */
export function PlayerList({
  players,
  scores,
  drawerId,
  guessedIds = [],
  meId,
  className,
}: {
  players: Player[];
  scores: Score[];
  drawerId: string | null;
  guessedIds?: string[];
  meId?: string;
  className?: string;
}) {
  const scoreOf = (id: string) => scores.find((s) => s.playerId === id)?.score ?? 0;
  const ranked = [...players].sort((a, b) => scoreOf(b.id) - scoreOf(a.id));

  return (
    <ol aria-label="Players" className={cn("flex flex-col gap-1.5", className)}>
      {ranked.map((player, i) => {
        const drawing = player.id === drawerId;
        const guessed = guessedIds.includes(player.id);
        return (
          <li
            key={player.id}
            className={cn(
              "flex items-center gap-2 rounded-md border-2 border-ink px-2 py-1.5 text-ink",
              drawing ? "bg-yellow" : guessed ? "bg-lime" : "bg-paper",
            )}
          >
            <span className="w-5 shrink-0 text-center font-display text-[15px] tabular-nums">{i + 1}</span>
            <Avatar name={player.name} className={cn("size-8 text-[13px]", drawing && "animate-bob")} />
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
              <span className="truncate text-label">
                {player.name}
                {player.id === meId && <span className="text-ink-muted"> (you)</span>}
              </span>
              <span className="text-[13px] font-bold text-ink-muted tabular-nums">
                {scoreOf(player.id)} pts
                {drawing && <span className="font-extrabold uppercase text-ink"> · drawing</span>}
                {guessed && <span className="font-extrabold uppercase text-ink"> · guessed</span>}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
