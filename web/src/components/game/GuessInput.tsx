"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";

const MAX_GUESS = 50;

/** "Type your guess" + Guess. Clears after sending and keeps the focus, so you can keep typing. */
export function GuessInput({
  onGuess,
  disabled = false,
  placeholder = "Type your guess",
  className,
}: {
  onGuess: (text: string) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
}) {
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = text.trim();
    if (!clean || disabled) return;
    onGuess(clean);
    setText("");
    inputRef.current?.focus();
  }

  return (
    <form
      onSubmit={submit}
      className={cn("flex gap-2 rounded-lg border-3 border-ink bg-paper p-1.5 shadow-chunky-sm", className)}
    >
      <input
        ref={inputRef}
        value={disabled ? "" : text}
        onChange={(event) => setText(event.target.value.slice(0, MAX_GUESS))}
        disabled={disabled}
        placeholder={placeholder}
        aria-label={placeholder}
        maxLength={MAX_GUESS}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="send"
        className={cn(
          "h-tap-min min-w-0 flex-1 rounded-md border-3 border-ink bg-paper-sunken px-3 text-[17px] font-bold text-ink placeholder:text-ink-muted",
          "outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-70",
        )}
      />
      <Button type="submit" variant="primary" disabled={disabled || !text.trim()} className="shrink-0 px-4">
        Guess
      </Button>
    </form>
  );
}
