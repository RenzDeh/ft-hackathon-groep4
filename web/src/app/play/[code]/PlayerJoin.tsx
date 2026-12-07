"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { CodeTiles } from "@/components/ui/CodeTiles";
import { cn } from "@/components/ui/cn";
import { SwarmStar } from "@/components/ui/DroneLogo";
import { Panel } from "@/components/ui/Panel";
import { Avatar } from "@/components/ui/PlayerChip";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useElapsed } from "@/components/game/useElapsed";
import {
  MAX_PLAYERS,
  ROUND_END_SECONDS,
  getOrCreatePlayerId,
  isNameTaken,
  isValidGameCode,
  normalizePlayerName,
} from "@/lib/game";
import { useChannel } from "@/lib/realtime";
import { channels, type GameMessage, type Player } from "@/lib/types";
import { clearJoined, loadJoined, loadPlayerName, saveJoined } from "../playerStorage";
import type { StrokeChunk } from "@/components/canvas/DrawCanvas";
import { PlayerGameOver } from "./PlayerGameOver";
import { PlayerRound } from "./PlayerRound";
import { applyRoundMessage, loadRound, saveRound, type PhoneRound } from "./round";
import { useWakeLock } from "./useWakeLock";

const REALTIME_READY = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
const NAME_MAX = 20;
/** How long we wait for the host screen to show up in the channel before saying the game doesn't exist. */
const HOST_WAIT_MS = 5000;
/** How long we try to connect before saying there is no connection. */
const CONNECT_WAIT_MS = 8000;
const SAVE_DELAY_MS = 500;

function noopSubscribe() {
  return () => {};
}

function ignore() {}

export function PlayerJoin({ code }: { code: string }) {
  const isClient = useSyncExternalStore(noopSubscribe, () => true, () => false);
  if (!isClient) {
    return (
      <p role="status" className="p-6 text-body text-on-sky-muted">
        Finding your game…
      </p>
    );
  }
  if (!isValidGameCode(code)) return <Problem code={code} kind="invalid" />;
  return <PlayerGame code={code} />;
}

/** True once `active` has stayed true for `ms`. */
function useTimedOut(active: boolean, ms: number) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setDone(true), ms);
    return () => clearTimeout(timer);
  }, [active, ms]);
  return active && done;
}

function PlayerGame({ code }: { code: string }) {
  const [me, setMe] = useState<Player | null>(() => loadJoined(code));
  // A reload mid-round starts from what this tab saw last; the host's catch-up fills in the rest.
  const [round, setRound] = useState<PhoneRound | null>(() => (loadJoined(code) ? loadRound(code) : null));

  useEffect(() => {
    // The drawer's strokes change it ±10 times a second: save at most twice a second.
    const timer = setTimeout(() => saveRound(code, round), SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [code, round]);

  const onMessage = useCallback((msg: GameMessage) => {
    setRound((current) => applyRoundMessage(current, msg));
  }, []);

  const { send, connected, players: presence } = useChannel(REALTIME_READY ? channels.game(code) : null, onMessage, {
    presence: me ? { ...me, role: "player" } : null,
  });

  // Private channel: only this phone hears its word options and its own word.
  useChannel(REALTIME_READY && me ? channels.player(code, me.id) : null, onMessage, {
    presence: me ? { ...me, role: "player" } : null,
  });
  // The drawer's pick goes only to the host, never to the guessers.
  const { send: sendHost } = useChannel(REALTIME_READY && me ? channels.host(code) : null, ignore);

  const hostOnline = !REALTIME_READY || presence.some((p) => p.role === "host");
  const players: Player[] = presence.filter((p) => p.role === "player").map(({ id, name }) => ({ id, name }));

  // Names of everyone seen in this game, so a player who drops out of Presence keeps their name and score.
  const [known, setKnown] = useState<Player[]>([]);
  const fresh = players.filter((p) => !known.some((k) => k.id === p.id && k.name === p.name));
  if (fresh.length > 0) setKnown([...known.filter((k) => !fresh.some((f) => f.id === k.id)), ...fresh]);
  const gone = known.filter((k) => !players.some((p) => p.id === k.id) && round?.scores.some((s) => s.playerId === k.id));
  const roundPlayers = gone.length > 0 ? [...players, ...gone] : players;

  // Screen stays on from joining until the final scores: the phone is the controller the whole game.
  useWakeLock(me !== null && !round?.gameOver);

  // After the last round the word and the round's points stay up a few seconds, then the final scores.
  const finalScreen = useElapsed(round?.gameOver ? round.endedAt : null, ROUND_END_SECONDS * 1000);

  const noConnection = useTimedOut(REALTIME_READY && !connected, CONNECT_WAIT_MS);
  const hostMissing = useTimedOut(REALTIME_READY && connected && !hostOnline, HOST_WAIT_MS);

  // Tell the host we're here, again whenever the host screen (re)appears or we reconnect.
  useEffect(() => {
    if (!REALTIME_READY || !me || !connected || !hostOnline) return;
    send({ type: "player_join", player: me });
  }, [me, connected, hostOnline, send]);

  function pick(word: string) {
    if (!me) return;
    const chosen: GameMessage = { type: "word_chosen", drawerId: me.id, word };
    setRound((current) => applyRoundMessage(current, chosen));
    sendHost(chosen);
  }

  const sendStroke = useCallback(
    (chunk: StrokeChunk) => {
      if (!me) return;
      const msg: GameMessage = { type: "stroke", drawerId: me.id, ...chunk };
      // Kept here too (broadcasts don't come back), so a reload gives the drawer their drawing back.
      setRound((current) => applyRoundMessage(current, msg));
      if (REALTIME_READY) send(msg);
    },
    [me, send],
  );

  /** Undo, Clear and Done: the drawer's own phone applies them too (broadcasts don't come back to the sender). */
  const sendDrawingEdit = useCallback(
    (msg: GameMessage) => {
      setRound((current) => applyRoundMessage(current, msg));
      if (REALTIME_READY) send(msg);
    },
    [send],
  );

  const sendGuess = useCallback(
    (text: string) => {
      if (!me) return;
      // To the host only: a raw guess may be the word, so it never goes to the other phones.
      sendHost({ type: "guess", playerId: me.id, text });
    },
    [me, sendHost],
  );

  function leave() {
    clearJoined();
    saveRound(code, null);
    setMe(null);
  }

  if (!me) {
    if (hostMissing) return <Problem code={code} kind="not_found" />;
    if (noConnection) return <Problem code={code} kind="offline" />;
    return (
      <NameForm
        code={code}
        players={players}
        ready={REALTIME_READY && connected && hostOnline}
        onJoin={(name) => setMe(saveJoined(code, name))}
      />
    );
  }

  const status: RoomStatus = !REALTIME_READY ? "offline" : !connected ? "reconnecting" : hostMissing ? "host_gone" : "live";

  if (round && finalScreen) {
    return (
      <PlayerGameOver
        me={me}
        players={roundPlayers}
        scores={round.scores}
        badge={<RoomBadge status={status} />}
        waiting={
          <>
            <Dots />
            {status === "host_gone" ? "The big screen is gone. Waiting for it to come back…" : "Waiting for the host…"}
          </>
        }
      />
    );
  }

  if (round) {
    return (
      <PlayerRound
        round={round}
        me={me}
        players={roundPlayers}
        badge={<RoomBadge status={status} />}
        onPick={pick}
        onStroke={sendStroke}
        onDrawingEdit={sendDrawingEdit}
        onGuess={sendGuess}
      />
    );
  }

  return (
    <WaitingRoom
      code={code}
      me={me}
      players={players}
      status={status}
      onLeave={leave}
    />
  );
}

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

function NameForm({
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
  // The host's own QR code carries ?name=, so hosting and playing on your phone is one scan.
  const [name, setName] = useState(() => new URLSearchParams(window.location.search).get("name")?.slice(0, NAME_MAX) || loadPlayerName());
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

  const badge = !REALTIME_READY ? (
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

type RoomStatus = "live" | "offline" | "reconnecting" | "host_gone";

function RoomBadge({ status }: { status: RoomStatus }) {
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

function WaitingRoom({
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
          <Button variant="ghost" onClick={onLeave} className="text-ink-muted enabled:hover:bg-paper-sunken">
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
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-live="polite">
            <PlayerTile player={me} you index={0} />
            {others.map((player, i) => (
              <PlayerTile key={player.id} player={player} index={i + 1} />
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

function PlayerTile({ player, you = false, index }: { player: Player; you?: boolean; index: number }) {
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

function Dots() {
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

function Problem({ code, kind }: { code: string; kind: "invalid" | "not_found" | "offline" }) {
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
