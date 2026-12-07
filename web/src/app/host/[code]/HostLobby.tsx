"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useElapsed } from "@/components/game/useElapsed";
import { writeDroneLog } from "@/lib/drone";
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  ROUND_END_SECONDS,
  addPlayer,
  createGame,
  endRound,
  handleMessage,
  loadWordPool,
  nextTurn,
  startGame,
  tick,
  type Step,
} from "@/lib/game";
import { useChannel, useHostAccess } from "@/lib/realtime";
import { SUPABASE_CONFIGURED } from "@/lib/supabase";
import { channels, parseSwarmMessage, type GameMessage, type GameState, type Player, type SwarmMessage } from "@/lib/types";
import { applyRoundMessage, type PhoneRound } from "../../play/[code]/round";
import { setupPath, useHostGame, type HostGame } from "../setupStorage";
import { catchUpMessages } from "./catchUp";
import { ConnectionBadge } from "./ConnectionBadge";
import { HostGameOver } from "./HostGameOver";
import { HostRound, type Announcement } from "./HostRound";
import { LobbyScreen, MissingGame } from "./LobbyScreen";
import { PlayerLinks, type SendToPlayer } from "./PlayerLinks";
import { roomPath, useRoomLink } from "./roomLink";

const TICK_MS = 500;
/** The longest the next turn waits for the drones to fly back to standby. */
const RETURN_TIMEOUT_MS = 30_000;
/** How long a drawer may be gone (a reload takes a few seconds) before their turn ends. */
const DRAWER_GRACE_MS = 10_000;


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


function useOrigin() {
  return useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => null,
  );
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
  // Claim the code (and swarm) first: the private channels only let this screen in as host after that.
  const access = useHostAccess(code, swarmId);
  const live = SUPABASE_CONFIGURED && access === "ok";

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

  const { send, connected, players: presence } = useChannel(live ? channels.game(code) : null, onMessage, {
    presence: { id: `host-${code}`, name: hostGame.hostName, role: "host" },
  });
  // The drawer's pick and every guess arrive here, so guessers never receive the word.
  useChannel(live ? channels.host(code) : null, onMessage);

  // An emergency stop from the operator tab or the bridge arrives on the swarm channel: stop the game too.
  const onSwarmMessage = useCallback(
    (msg: SwarmMessage) => {
      if (msg.type === "emergency_stop" && msg.swarmId === swarmId) onMessage(msg);
    },
    [onMessage, swarmId],
  );

  // The bridge listens here: an emergency stop also lands the real drone. The host's Presence here announces
  // the game, so /admin/sim finds the running game of a swarm and shows it without a code, with its play area
  // and drones (also right after a refresh of the sim, before the next round starts).
  const { send: sendSwarm } = useChannel<SwarmMessage>(live ? channels.swarm(swarmId) : null, onSwarmMessage, {
    parse: parseSwarmMessage,
    presence: {
      id: `host-${code}`,
      name: hostGame.hostName,
      role: "host",
      area: hostGame.settings.area,
      ceilingHeight: hostGame.settings.ceilingHeight,
      droneCount: hostGame.settings.droneCount,
      mode: hostGame.settings.mode,
    },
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
    if (SUPABASE_CONFIGURED) {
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
        area: game.settings.area,
        ceilingHeight: game.settings.ceilingHeight,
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
    game.settings.area,
    game.settings.ceilingHeight,
    game.drawerId,
    game.chooseEndsAt,
    game.wordOptions,
    game.word,
  ]);

  // The drawer's phone is gone (closed, crashed, out of range): wait a little for a reload, then end the turn
  // with drawer_left and carry on with the next drawer. Without Supabase nobody is ever online, so not then.
  const drawerAway = SUPABASE_CONFIGURED && inTurn && !drawerOnline && !stopped;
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

  if (access === "denied") return <MissingGame code={code} taken />;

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
        {live && <PlayerLinks code={code} playerIds={game.players.map((p) => p.id)} onChange={onLinkChange} />}
        <HostRound
          game={game}
          view={view}
          announcement={announcement}
          room={{ open: room.open, progress: room.progress, href: roomPath(code) }}
          stopped={stopped}
          returnNotice={returnNotice}
          drawerAway={drawerAway}
          onEmergencyStop={stopEverything}
          badge={<ConnectionBadge connected={connected} />}
        />
      </>
    );
  }

  return (
    <LobbyScreen
      code={code}
      hostGame={hostGame}
      players={players}
      origin={origin}
      starting={starting}
      onStart={start}
      badge={<ConnectionBadge connected={connected} />}
    />
  );
}
