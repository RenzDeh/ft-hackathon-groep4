"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useElapsed } from "@/components/game/useElapsed";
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
  ROUND_END_SECONDS,
  addPlayer,
  createGame,
  endRound,
  handleMessage,
  joinPath,
  joinUrl,
  loadWordPool,
  nextTurn,
  sortedScores,
  startGame,
  tick,
  wordHint,
  type Step,
} from "@/lib/game";
import { writeDroneLog } from "@/lib/drone";
import { useChannel } from "@/lib/realtime";
import { channels, parseSwarmMessage, type GameMessage, type GameMode, type GameState, type Player, type SwarmMessage } from "@/lib/types";
import { applyRoundMessage, type PhoneRound } from "../../play/[code]/round";
import { setupPath, useHostGame, type HostGame } from "../setupStorage";
import { HostGameOver } from "./HostGameOver";
import { HostRound, type Announcement } from "./HostRound";
import { PlayerLinks, type SendToPlayer } from "./PlayerLinks";
import { roomPath, useRoomLink } from "./roomLink";

const REALTIME_READY = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
const TICK_MS = 500;
const MODE_NAMES: Record<GameMode, string> = { skribbl: "Skribbl", repeat: "Repeat", live_follow: "Live follow" };
/** The longest the next turn waits for the drones to fly back to standby. */
const RETURN_TIMEOUT_MS = 30_000;
/** How long a drawer may be gone (a reload takes a few seconds) before their turn ends. */
const DRAWER_GRACE_MS = 10_000;

/**
 * What a phone that (re)connects mid-game needs to land in the current phase, in the order the game sent it.
 * Phones ignore what they already know, so sending it on every reconnect is safe. The word only goes to the drawer.
 */
function catchUpMessages(game: GameState, view: PhoneRound | null, playerId: string): GameMessage[] {
  if (game.phase === "lobby" || !game.drawerId) return [];
  const drawerId = game.drawerId;
  const drawer = playerId === drawerId;
  const scores = sortedScores(game.scores);
  const messages: GameMessage[] = [
    {
      type: "start_round",
      round: game.round,
      totalRounds: game.settings.rounds,
      drawerId,
      chooseEndsAt: game.chooseEndsAt ?? Date.now(),
      droneCount: game.settings.droneCount,
      mode: game.settings.mode,
      ...(drawer && game.phase === "choosing_word" ? { wordOptions: game.wordOptions } : {}),
    },
  ];
  if (game.phase === "drawing" && game.word && game.drawEndsAt !== null) {
    messages.push({ type: "word_chosen", drawerId, hint: wordHint(game.word), drawEndsAt: game.drawEndsAt });
    if (drawer) messages.push({ type: "word_chosen", drawerId, word: game.word });
    if (game.drawingDone) messages.push({ type: "drawing_done", drawerId });
  }
  for (const id of game.correctGuessers) {
    messages.push({ type: "correct_guess", playerId: id, points: view?.gains[id] ?? 0, scores });
  }
  if (game.phase === "round_end" || game.phase === "game_over") {
    messages.push({
      type: "round_end",
      round: game.round,
      word: game.word ?? "",
      reason: view?.endReason ?? "time_up",
      scores,
      gameOver: game.phase === "game_over",
    });
  }
  return messages;
}

function noopSubscribe() {
  return () => {};
}

export function HostLobby({ code }: { code: string }) {
  const isClient = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const hostGame = useHostGame(code);
  if (!isClient) {
    return (
      <p role="status" className="p-10 text-body-lg text-on-sky-muted">
        Opening the lobby…
      </p>
    );
  }
  if (!hostGame) return <MissingGame code={code} />;
  // New settings for this code (Change game mode) mean a fresh lobby, even if Next kept the old one alive.
  return <Lobby key={hostGame.createdAt} code={code} hostGame={hostGame} />;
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

/** localhost only works on this laptop: a QR code to it is useless for phones. */
function isLocalOnly(origin: string) {
  const host = new URL(origin).hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}

function Lobby({ code, hostGame }: { code: string; hostGame: HostGame }) {
  const router = useRouter();
  const [game, setGame] = useState<GameState>(() => createGame(code, hostGame.settings));
  const gameRef = useRef(game);
  const sendAllRef = useRef<(msg: GameMessage) => boolean>(() => false);
  const linksRef = useRef(new Map<string, SendToPlayer>());
  const [onlineIds, setOnlineIds] = useState<string[]>([]);
  const [starting, setStarting] = useState(false);
  const origin = useOrigin();
  // The host screen shows what every phone sees (chat, bubbles, points), so it follows its own broadcasts.
  const viewRef = useRef<PhoneRound | null>(null);
  const [view, setView] = useState<PhoneRound | null>(null);
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const [stopped, setStopped] = useState(false);
  const [returnNotice, setReturnNotice] = useState<string | null>(null);
  const wordPoolRef = useRef<string[]>([]);
  const swarmId = hostGame.settings.swarmId;

  /** Runs one step of the game logic on the latest state and broadcasts what it says to everyone. */
  const dispatch = useCallback((run: (state: GameState) => Step) => {
    const step = run(gameRef.current);
    if (step.state === gameRef.current && step.outgoing.length === 0) return;
    gameRef.current = step.state;
    setGame(step.state);
    let nextView = viewRef.current;
    for (const out of step.outgoing) {
      if (out.to !== "all") {
        linksRef.current.get(out.to.playerId)?.(out.message);
        continue;
      }
      sendAllRef.current(out.message);
      // Only what everyone may see: never the drawer's words or the chat of players who already guessed.
      nextView = applyRoundMessage(nextView, out.message);
      if (out.message.type === "correct_guess") {
        const { playerId, points } = out.message;
        setAnnouncement({ id: `${Date.now()}-${playerId}`, playerId, points });
      }
    }
    if (nextView !== viewRef.current) {
      viewRef.current = nextView;
      setView(nextView);
    }
  }, []);

  const onLinkChange = useCallback((playerId: string, sendTo: SendToPlayer | null) => {
    if (sendTo) {
      linksRef.current.set(playerId, sendTo);
      // A phone that (re)connects mid-game gets the current turn, so a reload lands back in the same phase.
      for (const msg of catchUpMessages(gameRef.current, viewRef.current, playerId)) sendTo(msg);
    } else {
      linksRef.current.delete(playerId);
    }
    setOnlineIds((ids) => {
      const has = ids.includes(playerId);
      if (sendTo && !has) return [...ids, playerId];
      if (!sendTo && has) return ids.filter((id) => id !== playerId);
      return ids;
    });
  }, []);

  // The room page (3D sim on a second screen) flies what the host says; in a real game it stays closed.
  const flying = game.phase === "drawing" && game.drawingDone;
  const roomState = useRef({ turn: "", flying: false, strokes: game.strokes });
  roomState.current = { turn: `${game.round}:${game.drawerId}`, flying, strokes: game.strokes };
  // A stop pressed in the room (operator tab, space bar there) ends the round here too, also without Supabase.
  const room = useRoomLink(
    code,
    () => sendRoomState(),
    (reason) => onMessage({ type: "emergency_stop", swarmId, reason }),
  );
  function sendRoomState() {
    const { turn, flying, strokes } = roomState.current;
    room.send({ type: "state", turn, drones: flying ? "flying" : "standby", strokes: flying ? strokes : [] });
  }
  const roomRef = useRef(room);
  useEffect(() => {
    roomRef.current = room;
  });

  const onMessage = useCallback(
    (msg: GameMessage) => {
      // An emergency stop from elsewhere (operator tab, bridge): land the sim drones too.
      if (msg.type === "emergency_stop") {
        roomRef.current.send({ type: "emergency_stop", reason: msg.reason ?? "Emergency stop" });
        setStopped(true);
      }
      dispatch((state) => handleMessage(state, msg));
    },
    [dispatch],
  );

  const { send, connected, players: presence } = useChannel(REALTIME_READY ? channels.game(code) : null, onMessage, {
    presence: { id: `host-${code}`, name: hostGame.hostName, role: "host" },
  });
  // The drawer's pick and every guess arrive here, so guessers never receive the word.
  useChannel(REALTIME_READY ? channels.host(code) : null, onMessage);

  // An emergency stop from the operator tab or the bridge arrives on the swarm channel: stop the game too.
  const onSwarmMessage = useCallback(
    (msg: SwarmMessage) => {
      if (msg.type === "emergency_stop" && msg.swarmId === swarmId) onMessage(msg);
    },
    [onMessage, swarmId],
  );

  // The bridge listens here: an emergency stop also lands the real drone.
  const { send: sendSwarm } = useChannel<SwarmMessage>(REALTIME_READY ? channels.swarm(swarmId) : null, onSwarmMessage, {
    parse: parseSwarmMessage,
  });

  useEffect(() => {
    sendAllRef.current = send;
  }, [send]);

  // Tell the room whenever the flight plan changes, and again when it (re)opens.
  const turn = `${game.round}:${game.drawerId}`;
  useEffect(() => {
    if (room.open) sendRoomState();
    // sendRoomState reads the latest state from a ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn, flying, room.open]);

  // Round over: the word and the points stay up at least a few seconds, and the next turn only starts once every
  // drone is back on standby (or after a time-out, with a notice). Without the room page (real drones, no
  // telemetry yet) only the few seconds count. After an emergency stop the host decides when.
  useEffect(() => {
    if (game.phase !== "round_end" || stopped) return;
    const startedAt = Date.now();
    const id = setInterval(() => {
      const away = roomRef.current.progress.away;
      const elapsed = Date.now() - startedAt;
      if (elapsed < ROUND_END_SECONDS * 1000 || (away > 0 && elapsed < RETURN_TIMEOUT_MS)) return;
      clearInterval(id);
      setReturnNotice(
        away > 0 ? `Started without ${away} ${away === 1 ? "drone" : "drones"}: not back on standby in time` : null,
      );
      dispatch((state) => nextTurn(state, wordPoolRef.current));
    }, TICK_MS);
    return () => clearInterval(id);
  }, [game.phase, turn, stopped, dispatch]);

  function stopEverything() {
    const reason = "Emergency stop pressed on the host screen";
    // The bridge lands the real drone, the room page lands the sim drones.
    if (REALTIME_READY) {
      sendSwarm({ type: "emergency_stop", swarmId, reason });
      writeDroneLog({ swarm_id: swarmId, drone_id: null, level: "error", type: "emergency_stop", message: reason });
    }
    room.send({ type: "emergency_stop", reason });
    setStopped(true);
    dispatch((state) => handleMessage(state, { type: "emergency_stop", swarmId, reason }));
  }

  // Space = emergency stop during a round, like the operator tab (not while typing or on a button: space clicks it).
  const inRound = game.phase === "choosing_word" || game.phase === "drawing" || game.phase === "round_end";
  const stopRef = useRef(stopEverything);
  useEffect(() => {
    stopRef.current = stopEverything;
  });
  useEffect(() => {
    if (!inRound || stopped) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.repeat) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName))) return;
      event.preventDefault();
      stopRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inRound, stopped]);

  function continueAfterStop() {
    // Fresh drones on their standby spots: the stopped ones landed wherever they were.
    room.send({ type: "reset" });
    setStopped(false);
    dispatch((state) => nextTurn(state, wordPoolRef.current));
  }

  // The drawer's private channel: their 3 words and, once chosen, their word. Sent again when their phone reconnects.
  const inTurn = game.phase === "choosing_word" || game.phase === "drawing";
  const drawerOnline = game.drawerId !== null && onlineIds.includes(game.drawerId);

  useEffect(() => {
    const sendDrawer = game.drawerId ? linksRef.current.get(game.drawerId) : undefined;
    if (!drawerOnline || !game.drawerId || !sendDrawer) return;
    if (game.phase === "choosing_word" && game.chooseEndsAt !== null) {
      sendDrawer({
        type: "start_round",
        round: game.round,
        totalRounds: game.settings.rounds,
        drawerId: game.drawerId,
        chooseEndsAt: game.chooseEndsAt,
        wordOptions: game.wordOptions,
        droneCount: game.settings.droneCount,
        mode: game.settings.mode,
      });
    }
    if (game.phase === "drawing" && game.word) {
      sendDrawer({ type: "word_chosen", drawerId: game.drawerId, word: game.word });
    }
  }, [
    drawerOnline,
    game.phase,
    game.round,
    game.settings.rounds,
    game.settings.droneCount,
    game.settings.mode,
    game.drawerId,
    game.chooseEndsAt,
    game.wordOptions,
    game.word,
  ]);

  // The drawer's phone is gone (closed, crashed, out of range): wait a little for a reload, then end the turn
  // with drawer_left and carry on with the next drawer. Without Supabase nobody is ever online, so not then.
  const drawerAway = REALTIME_READY && inTurn && !drawerOnline && !stopped;
  useEffect(() => {
    if (!drawerAway) return;
    const timer = setTimeout(() => dispatch((state) => endRound(state, "drawer_left")), DRAWER_GRACE_MS);
    return () => clearTimeout(timer);
  }, [drawerAway, turn, dispatch]);

  // Timers: pick a word for the drawer when time is up, end the drawing when time is up.
  useEffect(() => {
    if (!inTurn) return;
    const id = setInterval(() => dispatch((state) => tick(state)), TICK_MS);
    return () => clearInterval(id);
  }, [inTurn, dispatch]);

  // After the last round the word and the round's points stay up a few seconds, then the final scores.
  const finalScreen = useElapsed(game.phase === "game_over" ? (view?.endedAt ?? 0) : null, ROUND_END_SECONDS * 1000);

  // Only real phones join: without Supabase nobody can, and the lobby says so.
  const players: Player[] = presence.filter((p) => p.role === "player").map(({ id, name }) => ({ id, name }));
  const missing = Math.max(0, MIN_PLAYERS - players.length);
  const full = players.length >= MAX_PLAYERS;
  const url = origin ? joinUrl(code, origin) : joinPath(code);
  // The host plays too, on their own phone: their QR code has their name filled in.
  const hostUrl = `${url}${url.includes("?") ? "&" : "?"}name=${encodeURIComponent(hostGame.hostName)}`;
  const isHostPlayer = (player: Player) => player.name === hostGame.hostName;
  const hostJoined = players.some(isHostPlayer);
  // The join form is on the home page; /play on its own does not exist.
  const shortUrl = origin ? new URL(origin).host : "this site";

  async function start() {
    if (missing > 0 || starting) return;
    setStarting(true);
    const pool = await loadWordPool();
    wordPoolRef.current = pool.words;
    dispatch(() => {
      let state = createGame(code, hostGame.settings);
      for (const player of players.slice(0, MAX_PLAYERS)) state = addPlayer(state, player).state;
      return startGame(state, pool.words);
    });
    setStarting(false);
  }

  /** Same players (whoever's phone is still here) and settings, scores back to 0, straight into round 1. */
  function playAgain() {
    room.send({ type: "reset" });
    setStopped(false);
    setReturnNotice(null);
    setAnnouncement(null);
    void start();
  }

  /** Back to the setup with this game's values; the code stays, so the phones stay in the game. */
  function changeMode() {
    router.push(setupPath(code));
  }

  if (game.phase === "game_over" && finalScreen) {
    return (
      <HostGameOver
        game={game}
        onlineCount={players.length}
        starting={starting}
        onPlayAgain={playAgain}
        onChangeMode={changeMode}
        badge={<ConnectionBadge connected={connected} />}
      />
    );
  }

  if (game.phase !== "lobby") {
    return (
      <>
        {REALTIME_READY && <PlayerLinks code={code} playerIds={game.players.map((p) => p.id)} onChange={onLinkChange} />}
        <HostRound
          game={game}
          view={view}
          announcement={announcement}
          room={{ open: room.open, progress: room.progress, href: roomPath(code) }}
          stopped={stopped}
          returnNotice={returnNotice}
          drawerAway={drawerAway}
          onEmergencyStop={stopEverything}
          onContinue={continueAfterStop}
          badge={<ConnectionBadge connected={connected} />}
        />
      </>
    );
  }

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
            {!hostJoined && (
              <li className="flex flex-col items-center gap-2 rounded-lg border-3 border-dashed border-ink bg-paper p-3 text-center">
                <span className="text-caption uppercase text-ink-muted">Host · not playing yet</span>
                <span className="w-full truncate font-display text-heading-3">{hostGame.hostName}</span>
                <QRCodeSVG
                  value={hostUrl}
                  size={120}
                  marginSize={0}
                  bgColor="#ffffff"
                  fgColor="#121a3d"
                  title={`QR code for ${hostGame.hostName} to join game ${code}`}
                  className="size-24 rounded-sm border-2 border-ink bg-white p-1"
                />
                <span className="text-label">Scan with your own phone to play too</span>
              </li>
            )}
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
                {isHostPlayer(player) && <span className="text-caption uppercase text-ink-muted">Host</span>}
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
                <span className="text-label">
                  {!REALTIME_READY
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
  // Once connected, losing it is a reconnect, not a first connect: say so.
  const [wasConnected, setWasConnected] = useState(false);
  if (connected && !wasConnected) setWasConnected(true);
  if (!REALTIME_READY) return <StatusBadge tone="danger">No connection</StatusBadge>;
  if (connected) return <StatusBadge tone="success">Connected</StatusBadge>;
  return wasConnected ? <StatusBadge tone="warning">Reconnecting…</StatusBadge> : <StatusBadge>Connecting…</StatusBadge>;
}

function SettingChip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-8 items-center rounded-pill border-2 border-ink bg-paper-sunken px-3 text-label">
      {children}
    </span>
  );
}
