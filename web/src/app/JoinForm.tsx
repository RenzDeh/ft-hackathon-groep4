"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";

const CODE_LENGTH = 5;

function normalizeCode(value: string) {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, CODE_LENGTH);
}

export function JoinForm() {
  const router = useRouter();
  const [code, setCode] = useState("");

  function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!code) return;
    router.push(`/play/${code}`);
  }

  return (
    <form onSubmit={join} className="flex flex-col gap-3">
      <label htmlFor="game-code" className="text-caption uppercase text-ink-muted">
        Game code
      </label>
      <input
        id="game-code"
        name="code"
        value={code}
        onChange={(event) => setCode(normalizeCode(event.target.value))}
        placeholder="DRAW4"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="characters"
        spellCheck={false}
        enterKeyHint="go"
        maxLength={CODE_LENGTH}
        className="h-tap-lg w-full rounded-sm border border-line-strong bg-surface-sunken px-4 font-mono text-heading-2 font-semibold uppercase tracking-[0.2em] text-ink placeholder:text-ink-muted/50"
      />
      <Button type="submit" variant="primary" size="lg" block disabled={!code}>
        Join
      </Button>
    </form>
  );
}
