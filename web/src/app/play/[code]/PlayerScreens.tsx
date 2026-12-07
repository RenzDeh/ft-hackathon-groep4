"use client";

import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { CodeTiles } from "@/components/ui/CodeTiles";
import { cn } from "@/components/ui/cn";
import { SwarmStar } from "@/components/ui/DroneLogo";
import { Panel } from "@/components/ui/Panel";
import { Avatar } from "@/components/ui/PlayerChip";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { MAX_PLAYERS, getOrCreatePlayerId, isNameTaken, normalizePlayerName } from "@/lib/game";
import { SUPABASE_CONFIGURED } from "@/lib/supabase";
import type { Player } from "@/lib/types";
import { loadPlayerName } from "../playerStorage";

/**
 * The phone's screens outside a round: enter your name, the waiting room and the "can't join" problems.
 * They only show; PlayerJoin keeps the connection and decides which one is up.
 */

const NAME_MAX = 20;

function Screen({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <main
      className={cn(
        "mx-auto flex w-full flex-1 flex-col gap-6 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8 sm:py-10",
        className,
      )}
    >
      {children}
    </main>
  );
}

function GameHeader({ code, badge }: { code: string; badge: ReactNode }) {
  return (
    <header className="flex flex-col items-center gap-4 text-center">
      <div className="flex w-full items-center justify-between gap-3">
        <Link href="/" className="flex items-center gap-2 rounded-md text-label text-on-sky-muted hover:text-on-sky">
          <SwarmStar className="size-9" />
          Drone Draw
        </Link>
        {badge}
      </div>
      <span className="text-caption uppercase text-on-sky-muted">Game code</span>
      <CodeTiles code={code} size="md" />
    </header>
  );
}

export function NameForm({
  code,
  players,
  ready,
  onJoin,
}: {
  code: string;
  players: Player[];
  ready: boolean;
  onJoin: (name: string) => void;
}) {
  const [name, setName] = useState(loadPlayerName);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const clean = normalizePlayerName(name);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = !clean
      ? "Type a name first."
      : isNameTaken(players, clean, getOrCreatePlayerId())
        ? `"${clean}" is already playing. Pick another name.`
        : players.length >= MAX_PLAYERS
          ? `This game is full (${MAX_PLAYERS} players).`
          : null;
    setError(problem);
    setAttempt((n) => n + 1);
    if (!problem) onJoin(clean);
  }

  const badge = !SUPABASE_CONFIGURED ? (
    <StatusBadge tone="danger">No connection</StatusBadge>
  ) : ready ? (
    <StatusBadge tone="success">Game found</StatusBadge>
  ) : (
    <StatusBadge>Connecting…</StatusBadge>
  );

  return (
    <Screen className="max-w-[480px] sm:justify-center">
      <GameHeader code={code} badge={badge} />

      <Panel className="mt-auto flex animate-pop-in flex-col gap-4 sm:mt-0">
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <label htmlFor="player-name" className="font-display text-heading-2">
            Enter your name
          </label>
          <input
            id="player-name"
            name="name"
            value={name}
            onChange={(event) => {
              setName(event.target.value.slice(0, NAME_MAX));
              setError(null);
            }}
            maxLength={NAME_MAX}
            autoComplete="nickname"
            autoCapitalize="words"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            placeholder="Your name"
            aria-invalid={error ? true : undefined}
            aria-describedby="player-name-help"
            className={cn(
              "min-h-tap-lg w-full rounded-md border-3 border-ink bg-paper-sunken px-4 font-display text-heading-3 text-ink placeholder:text-ink-muted/60",
              "outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus",
              error && "border-danger",
            )}
          />
          <div id="player-name-help" className="flex items-start justify-between gap-3 text-body">
            {error ? (
              <p key={attempt} role="alert" className="animate-wiggle font-bold text-ink">
                <StatusBadge tone="danger" className="mr-2 align-middle">
                  Oops
                </StatusBadge>
                {error}
              </p>
            ) : (
              <p className="text-ink-muted">Everyone sees this name on the big screen.</p>
            )}
            <span className="shrink-0 text-label text-ink-muted tabular-nums">
              {clean.length}/{NAME_MAX}
            </span>
          </div>
          <Button type="submit" variant="primary" size="lg" block disabled={!ready}>
            {ready ? "Join" : "Connecting…"}
          </Button>
        </form>
      </Panel>
    </Screen>
  );
}

export type RoomStatus = "live" | "offline" | "reconnecting" | "host_gone";

export function RoomBadge({ status }: { status: RoomStatus }) {
  if (status === "offline") return <StatusBadge tone="danger">No connection</StatusBadge>;
  if (status === "reconnecting") return <StatusBadge tone="warning">Reconnecting…</StatusBadge>;
  if (status === "host_gone") return <StatusBadge tone="warning">No host</StatusBadge>;
  // The normal state: on a phone the top bar needs the room for the hint; problems above always show.
  return (
    <span className="hidden sm:block">
      <StatusBadge tone="success">Connected</StatusBadge>
    </span>
  );
}

export function WaitingRoom({
  code,
  me,
  players,
  status,
  onLeave,
}: {
  code: string;
  me: Player;
  players: Player[];
  status: RoomStatus;
  onLeave: () => void;
}) {
  const others = players.filter((p) => p.id !== me.id);
  // Many players: compact rows instead of big tiles, so the list stays short on a phone.
  const dense = players.length > 9;
  const message =
    status === "reconnecting"
      ? "Lost the connection. Reconnecting…"
      : status === "host_gone"
        ? "The big screen is gone. Waiting for it to come back…"
        : "Waiting for the host to start…";

  return (
    <Screen className="max-w-[480px] lg:max-w-6xl">
      <GameHeader code={code} badge={<RoomBadge status={status} />} />

      <div className="grid flex-1 gap-6 lg:grid-cols-[minmax(0,480px)_minmax(0,1fr)] lg:items-start">
        <Panel className="flex animate-pop-in flex-col items-center gap-4 text-center">
          <h1 className="font-display text-heading-1 text-yellow [paint-order:stroke_fill] [text-shadow:0_5px_0_var(--ink)] [-webkit-text-stroke:8px_var(--ink)]">
            You&apos;re in!
          </h1>
          <Avatar name={me.name} className="size-24 animate-bob text-[38px]" />
          <p className="w-full truncate font-display text-heading-2">{me.name}</p>
          <p role="status" className="flex items-center gap-3 text-body text-ink-muted">
            <Dots />
            {message}
          </p>
          {/* `!`: the ghost variant's light text would win and vanish on the paper panel. */}
          <Button variant="ghost" onClick={onLeave} className="text-ink-muted! enabled:hover:bg-paper-sunken">
            Leave game
          </Button>
        </Panel>

        <Panel as="section" aria-labelledby="others-title" className="flex flex-col gap-4">
          <div className="flex items-end justify-between gap-3">
            <h2 id="others-title" className="font-display text-heading-3">
              In the lobby
            </h2>
            <span className="text-label text-ink-muted tabular-nums">
              {players.length} / {MAX_PLAYERS}
            </span>
          </div>
          <ul className={cn("grid grid-cols-2 sm:grid-cols-3", dense ? "gap-2" : "gap-3")} aria-live="polite">
            <PlayerTile player={me} you index={0} dense={dense} />
            {others.map((player, i) => (
              <PlayerTile key={player.id} player={player} index={i + 1} dense={dense} />
            ))}
          </ul>
          {others.length === 0 && (
            <p className="text-body text-ink-muted">No one else yet. Tell your friends the code!</p>
          )}
        </Panel>
      </div>

    </Screen>
  );
}

function PlayerTile({
  player,
  you = false,
  index,
  dense = false,
}: {
  player: Player;
  you?: boolean;
  index: number;
  dense?: boolean;
}) {
  if (dense) {
    return (
      <li
        className={cn(
          "flex min-w-0 animate-pop-in items-center gap-2 rounded-lg border-3 border-ink px-2 py-1.5 shadow-chunky-sm",
          you ? "bg-yellow" : "bg-paper-sunken",
        )}
      >
        <Avatar name={player.name} className="size-7! text-[11px]!" />
        <span className="min-w-0 flex-1 truncate text-label">{player.name}</span>
        {you && <span className="shrink-0 text-caption uppercase">You</span>}
      </li>
    );
  }
  return (
    <li
      className={cn(
        "relative flex animate-pop-in flex-col items-center gap-2 rounded-lg border-3 border-ink p-3 text-center shadow-chunky-sm",
        you ? "bg-yellow" : "bg-paper-sunken",
        index % 2 === 0 ? "-rotate-1" : "rotate-1",
      )}
    >
      <Avatar name={player.name} className="size-12 text-[19px]" />
      <span className="w-full truncate text-label">{player.name}</span>
      {you && <span className="text-caption uppercase">You</span>}
    </li>
  );
}

export function Dots() {
  return (
    <span className="flex gap-1" aria-hidden>
      {[0, 1, 2].map((dot) => (
        <span
          key={dot}
          className="size-2 animate-twinkle rounded-pill bg-ink-muted"
          style={{ animationDelay: `${dot * 0.3}s`, animationDuration: "1.2s" }}
        />
      ))}
    </span>
  );
}

export function Problem({ code, kind }: { code: string; kind: "invalid" | "not_found" | "offline" }) {
  const copy = {
    invalid: {
      badge: "Not found",
      title: `"${code}" isn't a game code`,
      text: "Game codes have 5 letters or numbers. Check the big screen and try again.",
    },
    not_found: {
      badge: "Not found",
      title: `Game ${code} doesn't exist`,
      text: "There's no big screen hosting this code right now. Check the code, or ask the host to open the lobby.",
    },
    offline: {
      badge: "Offline",
      title: "Can't connect",
      text: "We can't reach the game. Check your Wi-Fi or mobile data and try again.",
    },
  }[kind];

  return (
    <Screen className="max-w-[480px] justify-center">
      <Panel className="flex animate-pop-in flex-col gap-4">
        <StatusBadge tone={kind === "offline" ? "danger" : "warning"} className="w-fit">
          {copy.badge}
        </StatusBadge>
        <h1 className="font-display text-heading-2">{copy.title}</h1>
        <p className="text-body text-ink-muted">{copy.text}</p>
        {kind === "invalid" ? null : (
          <Button variant="primary" size="lg" block onClick={() => window.location.reload()}>
            Try again
          </Button>
        )}
        <Link href="/" className={buttonClasses({ variant: kind === "invalid" ? "primary" : "secondary", size: "lg", block: true })}>
          Enter another code
        </Link>
      </Panel>
    </Screen>
  );
}
