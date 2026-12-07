import Link from "next/link";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/*
 * Building blocks of an admin page. Quiet and dense, like a developer console:
 * one font size family (13–14px), plain-case labels, 1px lines, colour only
 * for status and the one primary action.
 */

export type Crumb = { label: string; href?: string };

/** The page: a slim header bar (breadcrumb + actions) and the content under it. */
export function AdminPage({
  title,
  crumbs = [],
  actions,
  meta,
  children,
  className,
  wide = false,
}: {
  /** The page name: the last crumb and the h1. */
  title: string;
  /** Parent pages, before the title. */
  crumbs?: Crumb[];
  actions?: ReactNode;
  /** Small facts after the title (badges). */
  meta?: ReactNode;
  children: ReactNode;
  className?: string;
  wide?: boolean;
}) {
  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-10 flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line bg-surface/95 px-4 py-2 backdrop-blur-sm sm:px-6">
        <nav aria-label="Breadcrumb" className="min-w-0">
          <ol className="flex min-w-0 items-center gap-1.5 text-ui">
            {crumbs.map((crumb) => (
              <li key={crumb.label} className="flex shrink-0 items-center gap-1.5 text-ink-muted">
                {crumb.href ? (
                  <Link href={crumb.href} className="rounded-xs hover:text-ink">
                    {crumb.label}
                  </Link>
                ) : (
                  crumb.label
                )}
                <span aria-hidden className="text-line-strong">
                  /
                </span>
              </li>
            ))}
            <li className="flex min-w-0 items-center gap-2">
              <h1 aria-current="page" className="truncate font-medium text-ink">
                {title}
              </h1>
              {meta}
            </li>
          </ol>
        </nav>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </header>
      <div className={cn("mx-auto flex w-full flex-col gap-6 px-4 py-6 sm:px-6", wide ? "max-w-none" : "max-w-6xl", className)}>
        {children}
      </div>
    </div>
  );
}

/** A bordered block, optionally with a title row. */
export function Card({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
  ...props
}: Omit<ComponentPropsWithoutRef<"section">, "title"> & {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col rounded-md border border-line bg-surface-raised", className)} {...props}>
      {(title || actions) && (
        <header className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line px-4 py-2">
          <div className="flex min-w-0 items-baseline gap-2">
            {title && <h2 className="text-ui font-medium text-ink">{title}</h2>}
            {description && <p className="text-ui-sm text-ink-muted">{description}</p>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cn("min-w-0", bodyClassName)}>{children}</div>
    </section>
  );
}

/** One row of key figures, split by lines: no separate cards. Put StatTile children in it. */
export function StatStrip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <dl
      aria-label={label}
      className="grid grid-cols-2 overflow-hidden rounded-md border border-line bg-surface-raised lg:grid-cols-4 [&>div]:border-line [&>div:nth-child(n+3)]:border-t lg:[&>div:nth-child(n+3)]:border-t-0 [&>div:nth-child(even)]:border-l lg:[&>div:not(:first-child)]:border-l"
    >
      {children}
    </dl>
  );
}

export function StatTile({
  label,
  value,
  detail,
}: {
  label: string;
  value: ReactNode;
  /** Status in words or a short explanation under the value. */
  detail?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 px-4 py-3">
      <dt className="text-ui-sm text-ink-muted">{label}</dt>
      <dd className="flex min-w-0 flex-col gap-1">
        <span className="truncate text-[20px] leading-7 font-medium tracking-tight text-ink tabular-nums">{value}</span>
        {detail && <span className="flex min-w-0 flex-wrap items-center gap-2 text-ui-sm text-ink-muted">{detail}</span>}
      </dd>
    </div>
  );
}

/** A status in words with a small dot: for inline use in tables and strips (quieter than a badge). */
export function StatusText({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "success" | "warning" | "danger" | "accent" | "live";
  children: ReactNode;
}) {
  const dot = {
    neutral: "bg-ink-muted",
    success: "bg-success",
    warning: "bg-warning",
    danger: "bg-danger",
    accent: "bg-accent",
    live: "bg-brand",
  }[tone];
  const text = { neutral: "text-ink-muted", danger: "text-danger", warning: "text-warning" } as Record<string, string>;
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap", text[tone] ?? "text-ink")}>
      <span aria-hidden className={cn("size-1.5 shrink-0 rounded-pill", dot)} />
      {children}
    </span>
  );
}
