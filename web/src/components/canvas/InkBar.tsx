import { cn } from "@/components/ui/cn";

/** Below this share of ink left the bar turns orange. */
export const LOW_INK = 0.2;

/** How much line you can still draw: every drone is a bit of ink. `remaining` is 0–1. */
export function InkBar({
  remaining,
  droneCount,
  className,
}: {
  remaining: number;
  droneCount: number;
  className?: string;
}) {
  const share = Math.min(1, Math.max(0, remaining));
  const percent = Math.round(share * 100);
  const dronesLeft = Math.round(share * droneCount);
  const empty = dronesLeft === 0;
  const low = !empty && share < LOW_INK;

  return (
    <div className={cn("flex w-full flex-col gap-1", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-display text-[18px] tracking-[0.02em] text-on-sky tabular-nums">
          {empty ? "Out of ink" : low ? "Almost out of ink" : `Ink ${percent}%`}
        </span>
        <span className="text-label text-on-sky-muted tabular-nums">
          {dronesLeft} of {droneCount} drones
        </span>
      </div>
      <div
        role="meter"
        aria-label="Ink left"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent}% ink, ${dronesLeft} of ${droneCount} drones left`}
        className={cn("h-5 overflow-hidden rounded-pill border-3 border-ink bg-paper-sunken", empty && "animate-wiggle")}
      >
        <div
          className={cn(
            "h-full border-ink transition-[width] duration-150 ease-out",
            share > 0 && "border-r-3",
            low ? "bg-warning" : "bg-cyan",
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
      {empty && <p className="text-label text-on-sky">Out of ink: tap Done or erase something.</p>}
    </div>
  );
}
