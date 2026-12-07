"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { ensureSession, SUPABASE_CONFIGURED, supabase } from "./supabase";
import { parseGameMessage, presenceSchema, type GameMessage, type PresencePlayer } from "./types";

type ChannelOptions<T> = {
  parse?: (raw: unknown) => T | null;
  presence?: PresencePlayer | null;
  /**
   * Only send, never join: messages go over REST (httpSend). For a channel this user may send on but not
   * read, like a phone on `game:{code}:host` (supabase/migrations/0004_lockdown.sql).
   */
  sendOnly?: boolean;
};

const parseGame = parseGameMessage as (raw: unknown) => unknown;

/** Same players with the same values: keep the old array, so the component does not render again. */
function samePlayers(a: PresencePlayer[], b: PresencePlayer[]): boolean {
  return a.length === b.length && JSON.stringify(a) === JSON.stringify(b);
}

function readPresence(ch: RealtimeChannel): PresencePlayer[] {
  const seen = new Map<string, PresencePlayer>();
  for (const entries of Object.values(ch.presenceState())) {
    for (const entry of entries) {
      const result = presenceSchema.safeParse(entry);
      if (result.success && !seen.has(result.data.id)) seen.set(result.data.id, result.data);
    }
  }
  return [...seen.values()];
}

export function useChannel<T = GameMessage>(
  channelName: string | null,
  onMessage: (msg: T) => void,
  options: ChannelOptions<T> = {},
) {
  const channelRef = useRef<RealtimeChannel | null>(null);
  const handler = useRef(onMessage);
  const parse = options.parse ?? (parseGame as (raw: unknown) => T | null);
  const parser = useRef(parse);
  const [connected, setConnected] = useState(false);
  const [players, setPlayers] = useState<PresencePlayer[]>([]);

  const presenceId = options.presence?.id ?? null;
  const sendOnly = options.sendOnly ?? false;
  // The whole payload as text: a new object with the same values does not track again.
  const presenceJson = options.presence ? JSON.stringify(options.presence) : null;

  useEffect(() => {
    handler.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    parser.current = parse;
  }, [parse]);

  useEffect(() => {
    if (!channelName) return;
    let cancelled = false;
    let ch: RealtimeChannel | null = null;
    // Every channel is private (RLS on realtime.messages): join only with the signed-in user's token.
    ensureSession()
      .then(() => {
        if (cancelled) return;
        ch = supabase().channel(channelName, {
          config: {
            private: true,
            broadcast: { self: false },
            presence: { enabled: !sendOnly, key: presenceId ?? undefined },
          },
        });
        channelRef.current = ch;
        if (sendOnly) {
          setConnected(true);
          return;
        }
        const joined = ch;
        joined.on("broadcast", { event: "msg" }, ({ payload }) => {
          const msg = parser.current(payload);
          if (msg) handler.current(msg);
        });
        joined.on("presence", { event: "sync" }, () => {
          const next = readPresence(joined);
          setPlayers((current) => (samePlayers(current, next) ? current : next));
        });
        joined.subscribe((status, error) => {
          if (status === "CHANNEL_ERROR" && error) console.warn(`Realtime ${channelName}:`, error.message);
          setConnected(status === "SUBSCRIBED");
        });
      })
      .catch(() => setConnected(false));
    return () => {
      cancelled = true;
      setConnected(false);
      setPlayers([]);
      if (ch) supabase().removeChannel(ch);
      channelRef.current = null;
    };
  }, [channelName, presenceId, sendOnly]);

  useEffect(() => {
    const ch = channelRef.current;
    if (!ch || !connected || !presenceJson || sendOnly) return;
    ch.track(JSON.parse(presenceJson) as PresencePlayer);
  }, [connected, presenceJson, sendOnly]);

  const send = useCallback((msg: T) => {
    const ch = channelRef.current;
    if (!ch) return false;
    if (sendOnly) {
      ch.httpSend("msg", msg).then((result) => {
        if (!result.success) console.warn(`Realtime send on ${ch.topic} failed:`, result.error);
      });
    } else {
      ch.send({ type: "broadcast", event: "msg", payload: msg });
    }
    return true;
  }, [sendOnly]);

  return { send, connected, players };
}

export type Access = "pending" | "ok" | "denied";

/**
 * Runs a claim (claim_game / join_game, supabase/migrations/0004_lockdown.sql) for `key` and reports the result.
 * "ok" without Supabase: the game then runs on mocks without channels.
 */
function useClaim(key: string | null, claim: () => Promise<boolean>): Access {
  const [result, setResult] = useState<{ key: string; access: Access } | null>(null);
  const claimRef = useRef(claim);

  useEffect(() => {
    claimRef.current = claim;
  }, [claim]);

  useEffect(() => {
    if (!SUPABASE_CONFIGURED || !key) return;
    let cancelled = false;
    ensureSession()
      .then(() => claimRef.current())
      .then(
        (ok) => !cancelled && setResult({ key, access: ok ? "ok" : "denied" }),
        (error) => {
          console.warn("Realtime access check failed", error);
          if (!cancelled) setResult({ key, access: "denied" });
        },
      );
    return () => {
      cancelled = true;
    };
  }, [key]);

  if (!SUPABASE_CONFIGURED) return "ok";
  if (!key) return "pending";
  return result?.key === key ? result.access : "pending";
}

async function rpcBoolean(fn: string, args: Record<string, unknown>): Promise<boolean> {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw error;
  return data === true;
}

/**
 * The host screen claims its game code (and its swarm) before it joins any channel: the channels of
 * `game:{code}` and `swarm:{swarmId}` only let the host in after this. "denied": another browser hosts this code.
 */
export function useHostAccess(code: string, swarmId: string): Access {
  const claim = useCallback(() => rpcBoolean("claim_game", { game_code: code, game_swarm_id: swarmId }), [code, swarmId]);
  return useClaim(`${code}|${swarmId}`, claim);
}

/** A phone claims its player id in the game before it joins its private channel `game:{code}:player:{id}`. */
export function usePlayerAccess(code: string, playerId: string | null): Access {
  const claim = useCallback(
    () => (playerId ? rpcBoolean("join_game", { game_code: code, player: playerId }) : Promise.resolve(false)),
    [code, playerId],
  );
  return useClaim(playerId ? `${code}|${playerId}` : null, claim);
}
