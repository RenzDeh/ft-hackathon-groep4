import type { ReactNode } from "react";
import { cn } from "./cn";

type PlayerState = "default" | "drawing" | "guessed";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function PlayerChip({
  name,
  state = "default",
  meta,
  className,
}: {
  name: string;
  state?: PlayerState;
  meta?: ReactNode;
  className?: string;
}) {
  const label = meta ?? (state === "drawing" ? "drawing" : state === "guessed" ? "guessed" : null);

  return (
    <span
      className={cn(
        "inline-flex h-11 max-w-full items-center gap-2 rounded-pill border py-0 pl-1.5 pr-4 text-label",
        state === "drawing"
          ? "border-brand bg-brand-soft shadow-glow"
          : "border-line bg-surface-raised",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "grid size-8 shrink-0 place-items-center rounded-pill text-[13px] font-bold",
          state === "drawing" ? "bg-brand text-on-brand" : "bg-accent text-on-accent",
        )}
      >
        {initials(name)}
      </span>
      <span className="truncate">{name}</span>
      {label !== null && (
        <span
          className={cn(
            "shrink-0 font-mono font-medium",
            state === "guessed" ? "text-success" : "text-ink-muted",
          )}
        >
          {label}
        </span>
      )}
    </span>
  );
}
