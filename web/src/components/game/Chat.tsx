"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";

export type ChatLine = {
  id: string;
  name?: string;
  text: string;
  /** insider: chat between players who already guessed the word (only they see it). */
  tone?: "default" | "correct" | "close" | "system" | "insider";
};

const tones: Record<NonNullable<ChatLine["tone"]>, string> = {
  default: "",
  correct: "bg-lime font-bold",
  close: "bg-orange font-bold",
  system: "text-ink-muted italic",
  insider: "bg-lime/35",
};

/** Guesses and game events, newest at the bottom. `children` is the input under it (see #40). */
export function Chat({
  lines,
  children,
  large = false,
  className,
}: {
  lines: ChatLine[];
  children?: ReactNode;
  /** Projector size: readable from the back of the room. */
  large?: boolean;
  className?: string;
}) {
  const listRef = useRef<HTMLOListElement | null>(null);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [lines.length]);

  return (
    <div className={cn("flex min-h-0 flex-col gap-2", className)}>
      <ol
        ref={listRef}
        aria-label="Chat"
        aria-live="polite"
        className={cn(
          "flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain text-[15px] leading-snug",
          large && "lg:text-[20px]",
        )}
      >
        {lines.length === 0 && <li className="text-ink-muted">Guesses show up here.</li>}
        {lines.map((line) => (
          <li key={line.id} className={cn("rounded-sm px-1.5 py-0.5 break-words", tones[line.tone ?? "default"])}>
            {line.name && (
              <b>
                {line.name}
                {line.tone === "correct" || line.tone === "system" ? " " : ": "}
              </b>
            )}
            {line.text}
            {line.tone === "correct" && <span className="sr-only"> (correct)</span>}
            {line.tone === "insider" && <span className="text-[12px] font-extrabold uppercase text-ink-muted"> · guessed only</span>}
          </li>
        ))}
      </ol>
      {children}
    </div>
  );
}
