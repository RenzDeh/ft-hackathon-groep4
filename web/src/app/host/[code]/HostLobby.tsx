"use client";

import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { CodeTiles } from "@/components/ui/CodeTiles";
import { cn } from "@/components/ui/cn";
import { SwarmStar } from "@/components/ui/DroneLogo";
import { Panel } from "@/components/ui/Panel";
import { Avatar } from "@/components/ui/PlayerChip";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  addPlayer,
  createGame,
  handleMessage,
  joinPath,
  joinUrl,
  loadWordPool,
  startGame,
} from "@/lib/game";
import { mockPlayers } from "@/lib/mocks";
import { useChannel } from "@/lib/realtime";
import { channels, type GameMessage, type GameState, type Player } from "@/lib/types";
import { loadHostGame, type HostGame } from "../setupStorage";

const REALTIME_READY = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
const MOCK_JOIN_INTERVAL_MS = 1400;

function noopSubscribe() {
  return () => {};
}

export function HostLobby({ code }: { code: string }) {
  const isClient = useSyncExternalStore(noopSubscribe, () => true, () => false);
  if (!isClient) {
    return (
      <p role="status" className="p-10 text-body-lg text-on-sky-muted">
        Opening the lobby…
      </p>
    );
  }
  const hostGame = loadHostGame(code);
  if (!hostGame) return <MissingGame code={code} />;
  return <Lobby code={code} hostGame={hostGame} />;
}

function MissingGame({ code }: { code: string }) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-10">
      <Panel className="flex flex-col gap-4">
        <StatusBadge tone="warning" className="w-fit">
          Not found
        </StatusBadge>
        <h1 className="font-display text-heading-2">This screen doesn&apos;t know game {code}</h1>
        <p className="text-body text-ink-muted">
          A lobby opens on the screen where the game was created. Host a new game here to get a fresh code.
        </p>
        <Link href="/host" className={buttonClasses({ variant: "primary", size: "lg", block: true })}>
          Host a new game
        </Link>
      </Panel>
    </main>
  );
}

function useOrigin() {
  return useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => null,
  );
}

function useMockPlayers(enabled: boolean) {
  const [players, setPlayers] = useState<Player[]>([]);
  useEffect(() => {
    if (!enabled) return;
    const timers = mockPlayers.map((player, i) =>
      setTimeout(() => setPlayers((current) => [...current, player]), (i + 1) * MOCK_JOIN_INTERVAL_MS),
    );
    return () => timers.forEach(clearTimeout);
  }, [enabled]);
  return players;
}

function Lobby({ code, hostGame }: { code: string; hostGame: HostGame }) {
  const [game, setGame] = useState<GameState>(() => createGame(code, hostGame.settings));
  const [starting, setStarting] = useState(false);
  const origin = useOrigin();
  const demoPlayers = useMockPlayers(!REALTIME_READY);

  const onMessage = useCallback((msg: GameMessage) => {
    setGame((current) => handleMessage(current, msg).state);
  }, []);

  const { send, connected, players: presence } = useChannel(REALTIME_READY ? channels.game(code) : null, onMessage, {
    presence: { id: `host-${code}`, name: hostGame.hostName, role: "host" },
  });

  const players: Player[] = REALTIME_READY
    ? presence.filter((p) => p.role === "player").map(({ id, name }) => ({ id, name }))
    : demoPlayers;
  const missing = Math.max(0, MIN_PLAYERS - players.length);
  const full = players.length >= MAX_PLAYERS;
  const url = origin ? joinUrl(code, origin) : joinPath(code);
  const shortUrl = origin ? `${new URL(origin).host}/play` : "/play";

  async function start() {
    if (missing > 0 || starting) return;
    setStarting(true);
    const pool = await loadWordPool();
    let state = createGame(code, hostGame.settings);
    for (const player of players.slice(0, MAX_PLAYERS)) state = addPlayer(state, player).state;
    const step = startGame(state, pool.words);
    setGame(step.state);
    for (const out of step.outgoing) {
      if (out.to === "all") send(out.message);
    }
    setStarting(false);
  }

  if (game.phase !== "lobby") return <RoundStarting game={game} />;

  return (
    <main className="mx-auto grid w-full max-w-[1600px] flex-1 gap-6 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-36 sm:px-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-10 lg:py-10">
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
          <ConnectionBadge connected={connected} />
        </div>

        <Panel className="flex flex-col items-center gap-6 text-center">
          <p className="text-body-lg">
            Go to <span className="font-display text-heading-3 tracking-[0.02em]">{shortUrl}</span> and enter
          </p>
          <CodeTiles code={code} />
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

      <section aria-labelledby="players-title" className="flex flex-col gap-6">
        <Panel className="flex flex-1 flex-col gap-5">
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

          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4" aria-live="polite">
            {players.map((player, i) => (
              <li
                key={player.id}
                className={cn(
                  "flex animate-pop-in flex-col items-center gap-2 rounded-lg border-3 border-ink bg-paper-sunken p-3 text-center shadow-chunky-sm",
                  i % 2 === 0 ? "-rotate-1" : "rotate-1",
                )}
              >
                <Avatar name={player.name} className="size-16 text-[24px] lg:size-20 lg:text-[30px]" />
                <span className="w-full truncate font-display text-heading-3">{player.name}</span>
              </li>
            ))}
            {!full && (
              <li className="flex flex-col items-center justify-center gap-2 rounded-lg border-3 border-dashed border-ink-muted/50 p-3 text-center text-ink-muted">
                <span className="flex gap-1.5" aria-hidden>
                  {[0, 1, 2].map((dot) => (
                    <span
                      key={dot}
                      className="size-3 animate-twinkle rounded-pill bg-ink-muted"
                      style={{ animationDelay: `${dot * 0.3}s`, animationDuration: "1.2s" }}
                    />
                  ))}
                </span>
                <span className="text-label">{players.length === 0 ? "Waiting for players" : "Who's next?"}</span>
              </li>
            )}
          </ul>

          <div className="mt-auto flex flex-wrap items-center gap-2 border-t-3 border-dashed border-paper-sunken pt-4">
            <span className="mr-1 flex items-center gap-2 text-body">
              <Avatar name={hostGame.hostName} className="size-8 text-[13px]" />
              Hosted by <b>{hostGame.hostName}</b>
            </span>
            <SettingChip>Skribbl</SettingChip>
            <SettingChip>{hostGame.settings.droneCount} drones</SettingChip>
            <SettingChip>
              {hostGame.settings.rounds} rounds × {hostGame.settings.drawTimeSeconds}s
            </SettingChip>
            <SettingChip>
              {hostGame.area === "indoor" ? `Indoor · ${hostGame.ceilingHeight?.toFixed(1)} m` : "Outdoor"}
            </SettingChip>
            <Link href="/host" className="ml-auto text-label text-ink-muted underline underline-offset-4 hover:text-ink">
              Change settings
            </Link>
          </div>
        </Panel>

        <div className="hidden lg:block">
          <StartButton missing={missing} starting={starting} onStart={start} />
        </div>
      </section>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t-3 border-ink bg-sky-raised px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
        <StartButton missing={missing} starting={starting} onStart={start} />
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

function ConnectionBadge({ connected }: { connected: boolean }) {
  if (!REALTIME_READY) return <StatusBadge tone="warning">Demo mode</StatusBadge>;
  return connected ? <StatusBadge tone="success">Live</StatusBadge> : <StatusBadge>Connecting…</StatusBadge>;
}

function SettingChip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-8 items-center rounded-pill border-2 border-ink bg-paper-sunken px-3 text-label">
      {children}
    </span>
  );
}

function RoundStarting({ game }: { game: GameState }) {
  const drawer = game.players.find((p) => p.id === game.drawerId);
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-8 px-4 py-10 text-center">
      <span className="text-caption uppercase text-on-sky-muted">
        Round {game.round} of {game.settings.rounds}
      </span>
      {drawer && <Avatar name={drawer.name} className="size-28 animate-bob text-[44px]" />}
      <h1 className="font-display text-heading-1 [paint-order:stroke_fill] [text-shadow:0_5px_0_var(--ink)] [-webkit-text-stroke:8px_var(--ink)] sm:text-display-lg">
        {drawer ? `${drawer.name} is choosing a word…` : "Getting ready…"}
      </h1>
      <SwarmStar className="size-24" />
    </main>
  );
}
