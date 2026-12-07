"use client";

import { useSyncExternalStore } from "react";
import { cn } from "./cn";

const RADIUS = 26;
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
  const hurry = left > 0 && left <= hurryAt;
  const fraction = totalSeconds > 0 ? left / totalSeconds : 0;

  return (
    <div
      role="timer"
      aria-label={`${left} seconds left`}
      className={cn("relative inline-grid size-20 place-items-center", hurry && "animate-shake", className)}
    >
      <svg viewBox="0 0 64 64" className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle cx="32" cy="32" r="30" className="fill-paper stroke-ink" strokeWidth="3" />
        <circle
          cx="32"
          cy="32"
          r={RADIUS}
          fill="none"
          strokeWidth="7"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
          className={cn("transition-[stroke-dashoffset] duration-1000 ease-linear", hurry ? "stroke-danger" : "stroke-cyan")}
        />
      </svg>
      <span className="relative font-display text-[28px] leading-none text-ink tabular-nums">{left}</span>
    </div>
  );
}
