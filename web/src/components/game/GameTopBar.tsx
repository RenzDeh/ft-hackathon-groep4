import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { Timer } from "@/components/ui/Timer";

/** Round, timer and the hint (or the word, for the drawer) above the canvas. */
export function GameTopBar({
  round,
  totalRounds,
  timer,
  center,
  badge,
  className,
}: {
  round: number;
  totalRounds: number;
  timer: { endsAt: number; totalSeconds: number } | null;
  center: ReactNode;
  badge?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-lg border-3 border-ink bg-paper px-3 py-2 text-ink shadow-chunky-sm sm:gap-4 sm:px-4",
        className,
      )}
    >
      {timer ? (
        <Timer endsAt={timer.endsAt} totalSeconds={timer.totalSeconds} className="size-14 shrink-0 sm:size-16" />
      ) : (
        <span className="size-14 shrink-0 sm:size-16" aria-hidden />
      )}
      <div className="flex min-w-0 flex-1 flex-col items-center text-center">
        <span className="text-caption uppercase text-ink-muted tabular-nums">
          Round {round} of {totalRounds}
        </span>
        {/* Two lines at most: a long name or word wraps instead of being cut off. */}
        <div className="line-clamp-2 w-full break-words">{center}</div>
      </div>
      <div className="flex w-14 shrink-0 justify-end sm:w-auto">{badge}</div>
    </div>
  );
}

/** The blanks guessers see: `_ _ _ _ _`. */
export function WordHint({ hint }: { hint: string }) {
  const letters = hint.replace(/[^_]/g, "").length;
  return (
    <span>
      <span className="sr-only">{letters} letters</span>
      <span
        aria-hidden
        className="font-display text-[20px] leading-7 tracking-[0.12em] whitespace-pre-wrap sm:text-heading-2 sm:tracking-[0.18em]"
      >
        {hint}
      </span>
    </span>
  );
}
