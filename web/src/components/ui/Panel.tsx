import type { HTMLAttributes } from "react";
import { cn } from "./cn";

type PanelProps = HTMLAttributes<HTMLElement> & {
  as?: "section" | "div" | "aside";
  tone?: "paper" | "sky";
};

export function Panel({ as: Tag = "section", tone = "paper", className, ...props }: PanelProps) {
  return (
    <Tag
      className={cn(
        "rounded-xl border-3 p-5 shadow-panel sm:p-7",
        tone === "paper" ? "border-ink bg-paper text-ink" : "border-sky-line bg-sky-raised text-on-sky",
        className,
      )}
      {...props}
    />
  );
}
