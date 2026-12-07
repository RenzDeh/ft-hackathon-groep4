import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/*
 * A semantic data table for the admin: a caption, column headers with scope,
 * quiet row dividers and numbers in tabular figures. On a narrow screen the
 * table scrolls inside its own box, so the page never scrolls sideways.
 */

export function AdminTable({
  caption,
  captionHidden = true,
  children,
  className,
}: {
  /** What the table shows, for screen readers (and visible when captionHidden is false). */
  caption: string;
  captionHidden?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("w-full overflow-x-auto overscroll-x-contain", className)}>
      <table className="w-full border-collapse text-left text-ui">
        <caption className={cn(captionHidden ? "sr-only" : "px-4 py-2 text-left text-ui-sm text-ink-muted")}>{caption}</caption>
        {children}
      </table>
    </div>
  );
}

export function Th({ className, ...props }: ComponentPropsWithoutRef<"th">) {
  return (
    <th
      scope="col"
      className={cn(
        "h-10 border-b border-line bg-surface-sunken px-5 text-mono-sm font-semibold tracking-wide whitespace-nowrap text-ink-muted uppercase",
        className,
      )}
      {...props}
    />
  );
}

export function Td({ className, ...props }: ComponentPropsWithoutRef<"td">) {
  return <td className={cn("h-12 border-b border-line-subtle px-5 align-middle", className)} {...props} />;
}

export function Tr({ className, ...props }: ComponentPropsWithoutRef<"tr">) {
  return (
    <tr
      className={cn("transition-colors duration-150 ease-standard last:[&>td]:border-b-0 hover:bg-surface-hover motion-reduce:transition-none", className)}
      {...props}
    />
  );
}
