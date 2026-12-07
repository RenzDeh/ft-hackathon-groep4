"use client";

import { useSyncExternalStore } from "react";
import { cn } from "./cn";

const RADIUS = 28;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function subscribe(onTick: () => void) {
  const id = setInterval(onTick, 250);
  return () => clearInterval(id);
}

function currentSecond() {
  return Math.floor(Date.now() / 1000);
}

function serverSecond() {
  return null;
}

function format(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function Timer({
  endsAt,
  totalSeconds,
  hurryAt = 10,
  className,
}: {
  endsAt: number;
  totalSeconds: number;
  hurryAt?: number;
  className?: string;
}) {
  const nowSecond = useSyncExternalStore(subscribe, currentSecond, serverSecond);
  const left =
    nowSecond === null
      ? totalSeconds
      : Math.max(0, Math.min(totalSeconds, Math.ceil(endsAt / 1000) - nowSecond));
  const hurry = left <= hurryAt;
  const fraction = totalSeconds > 0 ? left / totalSeconds : 0;

  return (
    <div
      role="timer"
      aria-label={`${left} seconds left`}
      className={cn("inline-flex items-center gap-3", className)}
    >
      <svg viewBox="0 0 64 64" className="size-16 -rotate-90" aria-hidden>
        <circle cx="32" cy="32" r={RADIUS} fill="none" strokeWidth="6" className="stroke-surface-sunken" />
        <circle
          cx="32"
          cy="32"
          r={RADIUS}
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
          className={cn(
            "transition-[stroke-dashoffset] duration-1000 ease-linear motion-reduce:transition-none",
            hurry ? "stroke-warning" : "stroke-accent",
          )}
        />
      </svg>
      <span className={cn("font-mono text-numeral tabular-nums", hurry ? "text-warning" : "text-ink")}>
        {format(left)}
      </span>
    </div>
  );
}
