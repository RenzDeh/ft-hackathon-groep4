"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { parseGameMessage, presenceSchema, type GameMessage, type PresencePlayer } from "./types";

type ChannelOptions<T> = {
  parse?: (raw: unknown) => T | null;
  presence?: PresencePlayer | null;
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
    const ch = supabase().channel(channelName, {
      config: {
        broadcast: { self: false },
        presence: { enabled: true, key: presenceId ?? undefined },
      },
    });
    ch.on("broadcast", { event: "msg" }, ({ payload }) => {
      const msg = parser.current(payload);
      if (msg) handler.current(msg);
    });
    ch.on("presence", { event: "sync" }, () => {
      const next = readPresence(ch);
      setPlayers((current) => (samePlayers(current, next) ? current : next));
    });
    ch.subscribe((status) => setConnected(status === "SUBSCRIBED"));
    channelRef.current = ch;
    return () => {
      setConnected(false);
      setPlayers([]);
      supabase().removeChannel(ch);
      channelRef.current = null;
    };
  }, [channelName, presenceId]);

  useEffect(() => {
    const ch = channelRef.current;
    if (!ch || !connected || !presenceJson) return;
    ch.track(JSON.parse(presenceJson) as PresencePlayer);
  }, [connected, presenceJson]);

  const send = useCallback((msg: T) => {
    const ch = channelRef.current;
    if (!ch) return false;
    ch.send({ type: "broadcast", event: "msg", payload: msg });
    return true;
  }, []);

  return { send, connected, players };
}
