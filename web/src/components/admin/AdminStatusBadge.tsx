import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/*
 * The status badge of the admin theme (the first Drone Games design system),
 * next to AdminButton: the shared ui/StatusBadge follows the Arcade style of
 * the game. A short status in words with a dot in the same colour: the word
 * carries the meaning, the colour only helps.
 */

export type AdminStatusTone = "neutral" | "success" | "warning" | "danger" | "live";

const tones: Record<AdminStatusTone, string> = {
  neutral: "bg-surface-sunken text-ink-muted",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  // The one real drone that is connected: once per screen.
  live: "bg-brand text-on-brand",
};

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
        "inline-flex shrink-0 items-center gap-1 rounded-pill font-semibold whitespace-nowrap",
        large ? "h-9 px-4 text-body-lg" : "h-7 px-3 text-[13px] leading-4",
        tones[tone],
        className,
      )}
    >
      <span aria-hidden className={cn("shrink-0 rounded-pill bg-current", large ? "size-2.5" : "size-2")} />
      {children}
    </span>
  );
}
