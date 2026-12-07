import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { AdminButton } from "./AdminButton";

/*
 * The three states every admin list and page has besides its content:
 * loading, empty and error. Always in words, never only a spinner or a colour.
 */

/** Grey placeholder rows while data loads; the label is read out. */
export function LoadingState({ label = "Loading…", rows = 4, className }: { label?: string; rows?: number; className?: string }) {
  return (
    <div role="status" aria-busy="true" className={cn("flex flex-col gap-3 p-4", className)}>
      <span className="text-ui-sm text-ink-muted">{label}</span>
      <div aria-hidden className="flex flex-col gap-2">
        {Array.from({ length: rows }, (_, i) => (
          <div
            key={i}
            className="h-8 animate-pulse rounded-xs bg-surface-sunken motion-reduce:animate-none"
            style={{ width: `${100 - ((i * 17) % 35)}%` }}
          />
        ))}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  children,
  action,
  className,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-start gap-2 px-4 py-8 sm:items-center sm:text-center", className)}>
      <p className="text-ui font-medium text-ink">{title}</p>
      {children && <p className="max-w-prose text-ui-sm text-ink-muted">{children}</p>}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  message,
  onRetry,
  className,
}: {
  title?: string;
  message?: string | null;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-wrap items-start justify-between gap-3 rounded-sm border border-danger/50 bg-danger-soft px-4 py-3",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-ui font-medium text-danger">{title}</p>
        {message && <p className="text-ui-sm wrap-break-word text-ink">{message}</p>}
      </div>
      {onRetry && (
        <AdminButton size="sm" onClick={onRetry}>
          Try again
        </AdminButton>
      )}
    </div>
  );
}

/** A one-line message above content: info (neutral), warning or danger. Text first, colour helps. */
export function Notice({
  tone = "neutral",
  title,
  children,
  className,
}: {
  tone?: "neutral" | "warning" | "danger" | "success";
  title?: string;
  children?: ReactNode;
  className?: string;
}) {
  const tones = {
    neutral: "border-line bg-surface-sunken",
    warning: "border-warning/40 bg-warning-soft",
    danger: "border-danger/50 bg-danger-soft",
    success: "border-success/40 bg-success-soft",
  };
  const titleTone = { neutral: "text-ink", warning: "text-warning", danger: "text-danger", success: "text-success" };
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn("flex flex-col gap-0.5 rounded-sm border px-4 py-3 text-ui-sm", tones[tone], className)}
    >
      {title && <p className={cn("text-ui font-medium", titleTone[tone])}>{title}</p>}
      {children && <div className="text-ink">{children}</div>}
    </div>
  );
}
