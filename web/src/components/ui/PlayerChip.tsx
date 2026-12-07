import type { ReactNode } from "react";
import { cn } from "./cn";

type PlayerState = "default" | "drawing" | "guessed";

const AVATAR_COLORS = ["bg-yellow", "bg-pink", "bg-cyan", "bg-lime", "bg-orange", "bg-violet"];

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function avatarColor(name: string) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-pill border-2 border-ink font-display text-[15px] text-ink",
        avatarColor(name),
        className,
      )}
    >
      {initials(name)}
    </span>
  );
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
  const label = meta ?? (state === "drawing" ? "drawing" : state === "guessed" ? "guessed it" : null);

  return (
    <span
      className={cn(
        "inline-flex h-12 max-w-full items-center gap-2 rounded-pill border-3 border-ink py-0 pl-1 pr-4 text-label text-ink shadow-chunky-sm",
        state === "drawing" ? "bg-yellow" : state === "guessed" ? "bg-lime" : "bg-paper",
        className,
      )}
    >
      <Avatar name={name} className={state === "drawing" ? "animate-bob" : undefined} />
      <span className="truncate">{name}</span>
      {label !== null && <span className="shrink-0 text-[13px] font-extrabold uppercase tracking-[0.06em]">{label}</span>}
    </span>
  );
}
