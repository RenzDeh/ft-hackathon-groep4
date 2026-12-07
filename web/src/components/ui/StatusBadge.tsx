import type { ReactNode } from "react";
import { cn } from "./cn";

type StatusTone = "neutral" | "success" | "warning" | "danger" | "live";

const tones: Record<StatusTone, string> = {
  neutral: "bg-paper-sunken text-ink",
  success: "bg-success text-ink",
  warning: "bg-warning text-ink",
  danger: "bg-danger text-ink",
  live: "bg-pink text-ink",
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
        "inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-pill border-2 border-ink px-3 text-[13px] font-extrabold uppercase tracking-[0.06em]",
        tones[tone],
        className,
      )}
    >
      <span aria-hidden className={cn("size-2 rounded-pill bg-ink", tone === "live" && "animate-twinkle")} />
      {children}
    </span>
  );
}
