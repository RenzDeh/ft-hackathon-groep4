"use client";

import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import type { ReactNode } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { CodeTiles } from "@/components/ui/CodeTiles";
import { cn } from "@/components/ui/cn";
import { SwarmStar } from "@/components/ui/DroneLogo";
import { Panel } from "@/components/ui/Panel";
import { Avatar } from "@/components/ui/PlayerChip";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { MAX_PLAYERS, MIN_PLAYERS, joinPath, joinUrl } from "@/lib/game";
import { SUPABASE_CONFIGURED } from "@/lib/supabase";
import type { GameMode, Player } from "@/lib/types";
import { setupPath, type HostGame } from "../setupStorage";

const DENSE_FROM = 10;

const MODE_NAMES: Record<GameMode, string> = { skribbl: "Skribbl", repeat: "Repeat", live_follow: "Live follow" };

/** localhost only works on this laptop: a QR code to it is useless for phones. */
function isLocalOnly(origin: string) {
  const host = new URL(origin).hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}

/** The lobby on the big screen: how to join (code, QR), who is in, the settings and Start. Only shows; HostLobby runs the game. */
export function LobbyScreen({
  code,
  hostGame,
  players,
  origin,
  starting,
  onStart,
  badge,
}: {
  code: string;
  hostGame: HostGame;
  players: Player[];
  /** This page's origin (null before the first render in the browser): the QR code and the join hint use it. */
  origin: string | null;
  starting: boolean;
  onStart: () => void;
  badge: ReactNode;
}) {
  const missing = Math.max(0, MIN_PLAYERS - players.length);
  const full = players.length >= MAX_PLAYERS;
  // Past this many the tiles turn into compact rows, so a full lobby still fits one projector screen.
  const dense = players.length > DENSE_FROM;
  const over = Math.max(0, players.length - MAX_PLAYERS);
  const url = origin ? joinUrl(code, origin) : joinPath(code);
  // The join form is on the home page; /play on its own does not exist.
  const shortUrl = origin ? new URL(origin).host : "this site";

  return (
    <main className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-[minmax(0,1fr)] gap-6 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-36 sm:px-10 lg:h-dvh lg:max-h-dvh lg:min-h-[640px] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-[minmax(0,1fr)] lg:gap-10 lg:py-10">
      <section aria-labelledby="join-title" className="flex flex-col gap-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <SwarmStar className="size-12 shrink-0 sm:size-16" />
            <div className="flex flex-col">
              <span className="text-caption uppercase text-on-sky-muted">Lobby</span>
              <h1 id="join-title" className="font-display text-heading-2 sm:text-heading-1">
                Join the game!
              </h1>
            </div>
          </div>
          {badge}
        </div>

        <Panel className="flex flex-col items-center gap-6 text-center">
          <p className="text-body-lg">
            Go to <span className="font-display text-heading-3 tracking-[0.02em]">{shortUrl}</span> and enter
          </p>
          <CodeTiles code={code} />
          {origin && isLocalOnly(origin) && (
            <p role="alert" className="rounded-md border-3 border-ink bg-warning px-3 py-2 text-left text-label text-ink">
              Phones can&apos;t reach <b>{new URL(origin).host}</b>. Open this screen through the laptop&apos;s network
              address instead (the &quot;Network&quot; URL that <code>npm run dev</code> prints).
            </p>
          )}
          <div className="flex w-full items-center gap-4">
            <span className="h-[3px] flex-1 rounded-pill bg-paper-sunken" />
            <span className="text-caption uppercase text-ink-muted">or scan</span>
            <span className="h-[3px] flex-1 rounded-pill bg-paper-sunken" />
          </div>
          <div className="rounded-lg border-3 border-ink bg-white p-3 shadow-chunky">
            <QRCodeSVG
              value={url}
              size={220}
              marginSize={0}
              bgColor="#ffffff"
              fgColor="#121a3d"
              title={`QR code to join game ${code}`}
              className="size-44 sm:size-56 xl:size-64"
            />
          </div>
        </Panel>
      </section>

      <section aria-labelledby="players-title" className="flex min-h-0 flex-col gap-6">
        <Panel className="flex min-h-0 flex-1 flex-col gap-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="players-title" className="font-display text-heading-2">
              Players
            </h2>
            <span className="text-body-lg">
              <span key={players.length} className="inline-block animate-pop-in font-display text-heading-1 tabular-nums">
                {players.length}
              </span>
              <span className="text-ink-muted"> / {MAX_PLAYERS}</span>
            </span>
          </div>

          {over > 0 && (
            <p role="status" className="rounded-md border-3 border-ink bg-warning px-3 py-2 text-label text-ink">
              The game is full: only the first {MAX_PLAYERS} players play, {over} more {over === 1 ? "waits" : "wait"} for
              the next game.
            </p>
          )}

          {/* Few players: big tiles. Many: compact rows. The list scrolls inside the panel, so Start stays on screen. */}
          <ul
            className={cn(
              "-mx-2 grid min-h-0 content-start overflow-x-hidden overflow-y-auto overscroll-contain px-2 py-1",
              dense ? "grid-cols-2 gap-2 sm:grid-cols-3" : "grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5",
            )}
            aria-live="polite"
          >
            {players.map((player, i) => (
              <li
                key={player.id}
                className={cn(
                  "flex min-w-0 animate-pop-in rounded-lg border-3 border-ink bg-paper-sunken shadow-chunky-sm",
                  dense ? "items-center gap-2 px-2 py-1.5" : "flex-col items-center gap-2 p-3 text-center xl:gap-1 xl:p-2",
                  !dense && (i % 2 === 0 ? "-rotate-1" : "rotate-1"),
                  i >= MAX_PLAYERS && "border-dashed opacity-70",
                )}
              >
                <Avatar
                  name={player.name}
                  className={dense ? "size-9 text-[14px] xl:size-10 xl:text-[16px]" : "size-16 text-[24px] xl:size-12 xl:text-[19px]"}
                />
                <span className={cn("min-w-0 truncate", dense ? "flex-1 text-label xl:text-body-lg" : "w-full font-display text-heading-3")}>
                  {player.name}
                  {i >= MAX_PLAYERS && <span className="sr-only"> (waits for the next game)</span>}
                </span>
              </li>
            ))}
            {!full && (
              <li
                className={cn(
                  "flex items-center justify-center gap-2 rounded-lg border-3 border-dashed border-ink-muted/50 text-center text-ink-muted",
                  dense ? "px-2 py-1.5" : "flex-col p-3",
                )}
              >
                <span className="flex gap-1.5" aria-hidden>
                  {[0, 1, 2].map((dot) => (
                    <span
                      key={dot}
                      className="size-3 animate-twinkle rounded-pill bg-ink-muted"
                      style={{ animationDelay: `${dot * 0.3}s`, animationDuration: "1.2s" }}
                    />
                  ))}
                </span>
                <span className="text-label">
                  {!SUPABASE_CONFIGURED
                    ? "No connection: phones can't join (Supabase is not set up)"
                    : players.length === 0
                      ? "Waiting for players"
                      : "Who's next?"}
                </span>
              </li>
            )}
          </ul>

          <div className="mt-auto flex flex-wrap items-center gap-2 border-t-3 border-dashed border-paper-sunken pt-4">
            <span className="mr-1 flex items-center gap-2 text-body">
              <Avatar name={hostGame.hostName} className="size-8 text-[13px]" />
              Hosted by <b>{hostGame.hostName}</b>
            </span>
            <SettingChip>{MODE_NAMES[hostGame.settings.mode]}</SettingChip>
            <SettingChip>{hostGame.settings.droneCount} drones</SettingChip>
            <SettingChip>
              {hostGame.settings.rounds} rounds × {hostGame.settings.drawTimeSeconds}s
            </SettingChip>
            <SettingChip>
              {hostGame.area === "indoor" ? `Indoor · ${hostGame.ceilingHeight?.toFixed(1)} m` : "Outdoor"}
            </SettingChip>
            <Link href={setupPath(code)} className="ml-auto text-label text-ink-muted underline underline-offset-4 hover:text-ink">
              Change settings
            </Link>
          </div>
        </Panel>

        <div className="hidden lg:block">
          <StartButton missing={missing} starting={starting} onStart={onStart} />
        </div>
      </section>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t-3 border-ink bg-sky-raised px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
        <StartButton missing={missing} starting={starting} onStart={onStart} />
      </div>
    </main>
  );
}

function StartButton({ missing, starting, onStart }: { missing: number; starting: boolean; onStart: () => void }) {
  const label = starting
    ? "Starting…"
    : missing > 0
      ? `Waiting for ${missing} more ${missing === 1 ? "player" : "players"}`
      : "Start game";
  return (
    <Button variant="primary" size="lg" block disabled={missing > 0 || starting} onClick={onStart}>
      {label}
    </Button>
  );
}

function SettingChip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-8 items-center rounded-pill border-2 border-ink bg-paper-sunken px-3 text-label">
      {children}
    </span>
  );
}

/** `taken`: the code is held by another browser (claim_game said no), so this screen can't host it. */
export function MissingGame({ code, taken = false }: { code: string; taken?: boolean }) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-10">
      <Panel className="flex flex-col gap-4">
        <StatusBadge tone="warning" className="w-fit">
          Not found
        </StatusBadge>
        <h1 className="font-display text-heading-2">
          {taken ? `Game ${code} belongs to another host screen` : <>This screen doesn&apos;t know game {code}</>}
        </h1>
        <p className="text-body text-ink-muted">
          {taken
            ? "Only the browser that created this game can host it. Host a new game here to get a fresh code."
            : "A lobby opens on the screen where the game was created. Host a new game here to get a fresh code."}
        </p>
        <Link href="/host" className={buttonClasses({ variant: "primary", size: "lg", block: true })}>
          Host a new game
        </Link>
      </Panel>
    </main>
  );
}
