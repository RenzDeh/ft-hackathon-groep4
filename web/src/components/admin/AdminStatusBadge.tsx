import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/*
 * The status badge of the admin theme (the shared ui/StatusBadge follows the
 * Arcade style of the game). A short status in words with a dot in the same
 * colour: the word carries the meaning, the colour only helps.
 */

export type AdminStatusTone = "neutral" | "success" | "warning" | "danger" | "accent" | "live";

const tones: Record<AdminStatusTone, string> = {
  neutral: "border-line bg-surface-sunken text-ink-muted",
  success: "border-success/30 bg-success-soft text-success",
  warning: "border-warning/30 bg-warning-soft text-warning",
  danger: "border-danger/40 bg-danger-soft text-danger",
  // The swarm and the sim: neutral text, a cyan dot.
  accent: "border-line bg-surface-sunken text-ink",
  // Something that is live right now (the connected real drone, a bridge).
  live: "border-success/40 bg-success-soft text-success",
};

const dots: Partial<Record<AdminStatusTone, string>> = { accent: "bg-accent" };

export function AdminStatusBadge({
  tone = "neutral",
  large = false,
  children,
  className,
}: {
  tone?: AdminStatusTone;
  /** Projector size (host screen). */
  large?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-xs border font-medium whitespace-nowrap",
        large ? "h-9 px-3 text-body-lg" : "h-6 px-2 text-mono-sm",
        tones[tone],
        className,
      )}
    >
      <span aria-hidden className={cn("shrink-0 rounded-pill", dots[tone] ?? "bg-current", large ? "size-2.5" : "size-1.5")} />
      {children}
    </span>
  );
}
