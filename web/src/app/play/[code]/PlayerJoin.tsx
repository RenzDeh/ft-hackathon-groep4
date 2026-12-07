"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { StrokeChunk } from "@/components/canvas/DrawCanvas";
import { useElapsed } from "@/components/game/useElapsed";
import { ROUND_END_SECONDS, isValidGameCode } from "@/lib/game";
import { useChannel, usePlayerAccess } from "@/lib/realtime";
import { SUPABASE_CONFIGURED } from "@/lib/supabase";
import { channels, type GameMessage, type Player } from "@/lib/types";
import { clearJoined, loadJoined, saveJoined } from "../playerStorage";
import { PlayerGameOver } from "./PlayerGameOver";
import { PlayerRound } from "./PlayerRound";
import { Dots, NameForm, Problem, RoomBadge, WaitingRoom, type RoomStatus } from "./PlayerScreens";
import { applyRoundMessage, loadRound, saveRound, type PhoneRound } from "./round";
import { useWakeLock } from "./useWakeLock";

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

  const { send, connected, players: presence } = useChannel(SUPABASE_CONFIGURED ? channels.game(code) : null, onMessage, {
    presence: me ? { ...me, role: "player" } : null,
  });

  // Private channel: only this phone hears its word options and its own word. It claims its player id in the
  // game first (join_game), so nobody else can open this channel with the id they see in Presence.
  const access = usePlayerAccess(code, me?.id ?? null);
  useChannel(SUPABASE_CONFIGURED && me && access === "ok" ? channels.player(code, me.id) : null, onMessage, {
    presence: me ? { ...me, role: "player" } : null,
  });
  // The drawer's pick goes only to the host, never to the guessers.
  // Send only (over REST): phones may not read this channel, so they never see another player's guess.
  const { send: sendHost } = useChannel(SUPABASE_CONFIGURED && me ? channels.host(code) : null, ignore, {
    sendOnly: true,
  });

  const hostOnline = !SUPABASE_CONFIGURED || presence.some((p) => p.role === "host");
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

  const noConnection = useTimedOut(SUPABASE_CONFIGURED && !connected, CONNECT_WAIT_MS);
  const hostMissing = useTimedOut(SUPABASE_CONFIGURED && connected && !hostOnline, HOST_WAIT_MS);

  // Tell the host we're here, again whenever the host screen (re)appears or we reconnect.
  useEffect(() => {
    if (!SUPABASE_CONFIGURED || !me || !connected || !hostOnline) return;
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
      if (SUPABASE_CONFIGURED) send(msg);
    },
    [me, send],
  );

  /** Undo, Clear and Done: the drawer's own phone applies them too (broadcasts don't come back to the sender). */
  const sendDrawingEdit = useCallback(
    (msg: GameMessage) => {
      setRound((current) => applyRoundMessage(current, msg));
      if (SUPABASE_CONFIGURED) send(msg);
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
        ready={SUPABASE_CONFIGURED && connected && hostOnline}
        onJoin={(name) => setMe(saveJoined(code, name))}
      />
    );
  }

  const status: RoomStatus = !SUPABASE_CONFIGURED ? "offline" : !connected ? "reconnecting" : hostMissing ? "host_gone" : "live";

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
