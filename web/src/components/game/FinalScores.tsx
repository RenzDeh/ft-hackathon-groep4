import { cn } from "@/components/ui/cn";
import { Avatar } from "@/components/ui/PlayerChip";
import type { Player, Score } from "@/lib/types";

export type RankedPlayer = { id: string; name: string; score: number; rank: number };

/** Highest score first; equal scores share a place (1, 1, 3). Names come from `players`, scores decide who is in. */
export function rankPlayers(players: Player[], scores: Score[]): RankedPlayer[] {
  const sorted = [...scores].sort((a, b) => b.score - a.score);
  return sorted.map((s) => ({
    id: s.playerId,
    name: players.find((p) => p.id === s.playerId)?.name ?? "Someone",
    score: s.score,
    rank: sorted.findIndex((other) => other.score === s.score) + 1,
  }));
}

export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

/** "Abdullah", "Abdullah & Lars", "Abdullah, Lars & Renz"; past `max` names: "Abdullah, Lars, Renz & 4 more". */
export function joinNames(names: string[], max = Infinity): string {
  if (names.length > max) return `${names.slice(0, max).join(", ")} & ${names.length - max} more`;
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} & ${names.at(-1)}`;
}

const PLACES = [
  { color: "bg-yellow", height: "h-40 lg:h-56", tilt: "-rotate-1" },
  { color: "bg-cyan", height: "h-28 lg:h-40", tilt: "rotate-1" },
  { color: "bg-orange", height: "h-20 lg:h-28", tilt: "-rotate-1" },
];

/** The top 3 side by side, winner in the middle and highest. The place is always written on the block. */
export function Podium({ rows, meId, large = false }: { rows: RankedPlayer[]; meId?: string; large?: boolean }) {
  const top = rows.slice(0, 3);
  // 2nd, 1st, 3rd: the winner stands in the middle.
  const order = [top[1], top[0], top[2]].filter((row): row is RankedPlayer => row !== undefined);

  return (
    <ol aria-label="Podium" className="flex items-end justify-center gap-2 sm:gap-4">
      {order.map((row) => {
        const place = PLACES[Math.min(row.rank, 3) - 1];
        const first = row.rank === 1;
        return (
          <li
            key={row.id}
            className={cn("flex w-28 min-w-0 animate-pop-in flex-col items-center gap-2 sm:w-40", large && "lg:w-60")}
            style={{ animationDelay: `${(3 - Math.min(row.rank, 3)) * 160}ms` }}
          >
            <Avatar
              name={row.name}
              className={cn(
                first ? "size-16 animate-bob text-[26px]" : "size-12 text-[19px]",
                large && (first ? "lg:size-28 lg:text-[44px]" : "lg:size-20 lg:text-[32px]"),
              )}
            />
            <span className={cn("w-full truncate text-center font-display text-heading-3", large && "lg:text-heading-2")}>
              {row.name}
              {row.id === meId && <span className="text-on-sky-muted"> (you)</span>}
            </span>
            <span className={cn("font-display text-[20px] tabular-nums", large && "lg:text-heading-3")}>{row.score} pts</span>
            <div
              className={cn(
                "flex w-full items-start justify-center rounded-t-lg border-3 border-b-0 border-ink pt-2 text-ink shadow-chunky",
                place.color,
                place.height,
                place.tilt,
              )}
            >
              <span className={cn("font-display text-heading-2", large && "lg:text-display-lg")}>{ordinal(row.rank)}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Everyone in order of score, as a list: place, avatar, name, total. */
export function ScoreList({
  rows,
  meId,
  large = false,
  columns = false,
  label,
}: {
  rows: RankedPlayer[];
  meId?: string;
  large?: boolean;
  /** Big screens: two columns, top to bottom, so a long list fits without scrolling. */
  columns?: boolean;
  label: string;
}) {
  if (rows.length === 0) return null;
  return (
    <ol aria-label={label} className={cn("flex flex-col gap-1.5", columns && "lg:block lg:columns-2 lg:gap-3")}>
      {rows.map((row) => (
        <li
          key={row.id}
          className={cn(
            "flex items-center gap-3 rounded-md px-3 py-2 text-ink",
            row.id === meId ? "border-3 border-ink bg-yellow shadow-chunky-sm" : "bg-paper-sunken",
            large && (columns ? "lg:py-2" : "lg:py-3"),
            columns && "lg:mb-1.5 lg:break-inside-avoid",
          )}
        >
          <span className={cn("w-10 shrink-0 text-center font-display tabular-nums", large && "lg:w-14 lg:text-heading-3")}>
            {ordinal(row.rank)}
          </span>
          <Avatar name={row.name} className={cn("size-8 shrink-0 text-[13px]", large && "lg:size-10 lg:text-[16px]")} />
          <span className={cn("flex min-w-0 flex-1 font-bold", large && "lg:text-body-lg")}>
            <span className="truncate">{row.name}</span>
            {row.id === meId && <span className="shrink-0 whitespace-pre text-ink-muted"> (you)</span>}
          </span>
          <span className={cn("font-display tabular-nums", large && "lg:text-heading-3")}>{row.score}</span>
        </li>
      ))}
    </ol>
  );
}
