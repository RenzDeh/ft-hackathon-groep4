"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";

const CODE_LENGTH = 5;
const TILE_COLORS = ["bg-yellow", "bg-pink", "bg-cyan", "bg-lime", "bg-orange"];

function normalizeCode(value: string) {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, CODE_LENGTH);
}

export function JoinForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [focused, setFocused] = useState(false);
  const [joining, setJoining] = useState(false);

  function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!code) return;
    setJoining(true);
    router.push(`/play/${code}`);
  }

  return (
    <form onSubmit={join} className="flex flex-col gap-5">
      <label htmlFor="game-code" className="text-caption uppercase text-ink-muted">
        Game code
      </label>
      <div className="relative">
        <div className="grid grid-cols-5 gap-2 sm:gap-3" aria-hidden>
          {Array.from({ length: CODE_LENGTH }, (_, i) => {
            const char = code[i];
            const active = focused && i === Math.min(code.length, CODE_LENGTH - 1);
            return (
              <span
                key={char ? `${i}-${char}` : `${i}-empty`}
                className={cn(
                  "grid aspect-[4/5] place-items-center rounded-md border-3 border-ink font-display text-[40px] leading-none text-ink sm:text-[48px]",
                  char ? cn(TILE_COLORS[i], "animate-pop-in shadow-chunky") : "bg-paper-sunken",
                  active && "outline-3 outline-offset-2 outline-focus",
                )}
              >
                {char ?? (active ? <span className="h-8 w-1 animate-twinkle rounded-pill bg-ink" /> : "")}
              </span>
            );
          })}
        </div>
        <input
          id="game-code"
          name="code"
          value={code}
          onChange={(event) => setCode(normalizeCode(event.target.value))}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="go"
          maxLength={CODE_LENGTH}
          aria-describedby="game-code-hint"
          // `!`: the global :focus-visible ring would wrap all 5 tiles; the active tile shows the focus ring instead.
          className="absolute inset-0 h-full w-full cursor-text bg-transparent text-transparent caret-transparent outline-none! selection:bg-transparent"
        />
      </div>
      <p id="game-code-hint" className="text-body text-ink-muted">
        The code is on the big screen.
      </p>
      <Button type="submit" variant="primary" size="lg" block disabled={!code || joining}>
        {joining ? "Joining…" : "Join game"}
      </Button>
    </form>
  );
}
