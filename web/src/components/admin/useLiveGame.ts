"use client";

import { useCallback, useEffect, useState } from "react";
import { applyRoundMessage, type PhoneRound } from "@/app/play/[code]/round";
import { useChannel } from "@/lib/realtime";
import { channels, type GameMessage, type PresencePlayer, type Stroke } from "@/lib/types";
import { SUPABASE_CONFIGURED } from "./useDroneLogs";

/** A running game the admin sim can show: its code and the swarm that flies it. */
export type LiveGameTarget = { code: string; swarmId: string };

const NO_STROKES: Stroke[] = [];

export type LiveGame = {
  connected: boolean;
  /** The host screen of this game is in the channel (Presence). */
  hostOnline: boolean;
  /** The current turn, from the broadcasts on `game:{code}`; null until a round starts while we listen. */
  round: PhoneRound | null;
  /** What the drones fly: the finished drawing while the round runs, nothing otherwise (back to standby). */
  strokes: Stroke[];
  /** A name per player id, from Presence. */
  nameOf: (id: string | null | undefined) => string;
  /** Bumps on every new turn: a stopped swarm starts fresh on its standby spots. */
  turn: string;
};

/**
 * Follows a running game from the admin, read only: listens on `game:{code}` like a phone that never joins
 * (no Presence of its own, so the host never counts it as a player). Only messages every phone gets arrive
 * here, so the word stays hidden. A game already past its start gets picked up from its next round (the
 * drawing so far was sent before we listened).
 */
export function useLiveGame(code: string | null): LiveGame {
  const [round, setRound] = useState<PhoneRound | null>(null);
  const onMessage = useCallback((msg: GameMessage) => setRound((current) => applyRoundMessage(current, msg)), []);
  const { connected, players } = useChannel(SUPABASE_CONFIGURED && code ? channels.game(code) : null, onMessage);

  // Another game: forget the turn of the last one.
  const [shownCode, setShownCode] = useState(code);
  if (shownCode !== code) {
    setShownCode(code);
    setRound(null);
  }

  const nameOf = useCallback(
    (id: string | null | undefined) => players.find((p) => p.id === id)?.name ?? "Someone",
    [players],
  );
  const flying = round?.phase === "drawing" && round.drawingDone && round.strokes.length > 0;

  return {
    connected,
    hostOnline: players.some((p) => p.role === "host"),
    round,
    strokes: flying ? round.strokes : NO_STROKES,
    nameOf,
    turn: round ? `${round.round}:${round.drawerId}:${round.gameOver ? "over" : "on"}` : "",
  };
}

/** The status of the followed game, in words (never color alone). */
export function liveGameStatus(code: string, game: LiveGame): string {
  if (!SUPABASE_CONFIGURED) return "No Realtime (Supabase is not set up): the sim can't follow a game";
  if (!game.connected) return `Connecting to game ${code}…`;
  if (!game.hostOnline) return `Waiting for the host screen of game ${code}`;
  const { round } = game;
  if (!round) return "Host online · the drones fly from the next round that starts";
  const drawer = game.nameOf(round.drawerId);
  const prefix = `Round ${round.round}/${round.totalRounds}`;
  if (round.phase === "choosing") return `${prefix} · ${drawer} is choosing a word`;
  if (round.phase === "drawing") {
    if (!round.drawingDone) return `${prefix} · ${drawer} is drawing, the drones take off when it's done`;
    return round.strokes.length > 0
      ? `${prefix} · the drones fly ${drawer}'s drawing`
      : `${prefix} · empty drawing, nothing to fly`;
  }
  if (round.endReason === "emergency_stop") return `${prefix} · emergency stop, waiting for the host`;
  if (round.gameOver) return `Game over${round.endWord ? ` · the word was ${round.endWord}` : ""}`;
  return `${prefix} over${round.endWord ? ` · the word was ${round.endWord}` : ""} · drones back to standby`;
}

/** How long a connected channel must stay without a host before its game counts as gone (Presence syncs late). */
const GONE_AFTER_MS = 3000;
const HOST_PREFIX = "host-";

/**
 * The game codes a swarm channel announces: every host screen with a game on this swarm is in its Presence
 * as `host-{code}` (HostLobby). Reports a new host at once, a gone one only after a few quiet seconds, so the
 * sim does not jump back to the demo while a channel changes hands or reconnects.
 */
export function useReportGames(
  swarmId: string,
  presence: PresencePlayer[],
  connected: boolean,
  report: (swarmId: string, codes: string[]) => void,
) {
  const codes = presence
    .filter((p) => p.role === "host" && p.id.startsWith(HOST_PREFIX))
    .map((p) => p.id.slice(HOST_PREFIX.length))
    .sort()
    .join(",");
  useEffect(() => {
    const list = codes ? codes.split(",") : [];
    if (list.length > 0) {
      report(swarmId, list);
      return;
    }
    if (!connected) return;
    const timer = window.setTimeout(() => report(swarmId, []), GONE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [swarmId, codes, connected, report]);
}

/** Listens on `swarm:{swarmId}` only to see which games run on it. Not for the swarm the sim holds itself. */
export function GameWatcher({
  swarmId,
  onGames,
}: {
  swarmId: string;
  onGames: (swarmId: string, codes: string[]) => void;
}) {
  const { players, connected } = useChannel(channels.swarm(swarmId), ignore, { parse: () => null });
  useReportGames(swarmId, players, connected, onGames);
  return null;
}

function ignore() {}
