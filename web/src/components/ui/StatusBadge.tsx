import type { ReactNode } from "react";
import { cn } from "./cn";

type StatusTone = "neutral" | "success" | "warning" | "danger" | "live";

const tones: Record<StatusTone, string> = {
  neutral: "bg-surface-sunken text-ink-muted",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  live: "bg-brand text-on-brand",
};

export function StatusBadge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: StatusTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-pill px-3 text-[13px] font-semibold",
        tones[tone],
        className,
      )}
    >
      <span aria-hidden className="size-2 rounded-pill bg-current" />
      {children}
    </span>
  );
}
