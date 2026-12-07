import Link from "next/link";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/*
 * Building blocks of an admin page (light skin): a breadcrumb and title on the
 * grey page, white cards with a soft shadow, KPI cards with a coloured icon.
 */

export type Crumb = { label: string; href?: string };

export function AdminPage({
  title,
  crumbs = [],
  actions,
  meta,
  children,
  className,
  wide = false,
  fill = false,
}: {
  title: string;
  /** Parent pages, before the title. "Admin" is always first. */
  crumbs?: Crumb[];
  actions?: ReactNode;
  /** Small facts after the title (badges). */
  meta?: ReactNode;
  children: ReactNode;
  className?: string;
  wide?: boolean;
  /** The content fills the rest of the screen height (the simulator). */
  fill?: boolean;
}) {
  const trail: Crumb[] = [{ label: "Admin", href: "/admin" }, ...crumbs];
  return (
    <div
      className={cn(
        "mx-auto flex w-full flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8",
        wide ? "max-w-none" : "max-w-7xl",
        fill && "h-full min-h-[36rem]",
        className,
      )}
    >
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <nav aria-label="Breadcrumb">
            <ol className="flex flex-wrap items-center gap-1.5 text-ui-sm text-ink-muted">
              {trail.map((crumb) => (
                <li key={crumb.label} className="flex items-center gap-1.5">
                  {crumb.href ? (
                    <Link href={crumb.href} className="rounded-xs hover:text-link">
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
              <li aria-current="page" className="text-ink">
                {title}
              </li>
            </ol>
          </nav>
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <h1 className="truncate text-[22px] leading-8 font-semibold tracking-tight text-ink">{title}</h1>
            {meta}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      {fill ? <div className="flex min-h-0 flex-1 flex-col">{children}</div> : children}
    </div>
  );
}

/** A white card with a soft shadow, optionally with a title row. */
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
    <section
      className={cn("flex min-w-0 flex-col rounded-lg border border-line bg-surface-raised shadow-raised", className)}
      {...props}
    >
      {(title || actions) && (
        <header className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line px-5 py-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            {title && <h2 className="text-[15px] leading-6 font-semibold text-ink">{title}</h2>}
            {description && <p className="text-ui-sm text-ink-muted">{description}</p>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cn("min-w-0", bodyClassName)}>{children}</div>
    </section>
  );
}

export type KpiTone = "primary" | "warning" | "success" | "danger" | "neutral";

const KPI_TONE: Record<KpiTone, string> = {
  primary: "bg-primary-ui/10 text-primary-ui",
  warning: "bg-warning-soft text-warning",
  success: "bg-success-soft text-success",
  danger: "bg-danger-soft text-danger",
  neutral: "bg-surface-sunken text-ink-muted",
};

/** A row of KPI cards: 1 column on a phone, 2 on a tablet, 4 on a desktop. */
export function KpiGrid({ label, children }: { label: string; children: ReactNode }) {
  return (
    <dl aria-label={label} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 sm:gap-6">
      {children}
    </dl>
  );
}

/** A key figure: coloured icon tile and label on top, the value in a grey panel under it. */
export function KpiCard({
  icon,
  tone = "primary",
  label,
  value,
  detail,
}: {
  icon: ReactNode;
  tone?: KpiTone;
  label: string;
  value: ReactNode;
  /** Status in words or a short explanation next to the value. */
  detail?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-lg border border-line bg-surface-raised p-5 shadow-raised">
      <div className="flex items-center gap-3">
        <span aria-hidden className={cn("grid size-10 shrink-0 place-items-center rounded-md", KPI_TONE[tone])}>
          {icon}
        </span>
        <dt className="text-ui font-semibold text-ink">{label}</dt>
      </div>
      <dd className="flex min-h-20 flex-col justify-center gap-1 rounded-md bg-surface-sunken px-4 py-3">
        <span className="truncate text-[22px] leading-8 font-semibold tracking-tight text-ink tabular-nums">{value}</span>
        {detail && <span className="flex min-w-0 flex-wrap items-center gap-2 text-ui-sm text-ink-muted">{detail}</span>}
      </dd>
    </div>
  );
}

/** A status in words with a small dot: for inline use in tables (quieter than a badge). */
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
    live: "bg-success",
  }[tone];
  const text: Partial<Record<typeof tone, string>> = {
    neutral: "text-ink-muted",
    danger: "text-danger",
    warning: "text-warning",
    live: "text-success",
  };
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap", text[tone] ?? "text-ink")}>
      <span aria-hidden className={cn("size-1.5 shrink-0 rounded-pill", dot)} />
      {children}
    </span>
  );
}
