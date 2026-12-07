"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "./supabase";

/**
 * Generieke hook voor een Supabase Realtime broadcast-kanaal.
 * Alle berichten gaan als event "msg" met een JSON-payload.
 */
export function useChannel<T = unknown>(channelName: string | null, onMessage: (msg: T) => void) {
  const channelRef = useRef<RealtimeChannel | null>(null);
  const handler = useRef(onMessage);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    handler.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    if (!channelName) return;
    const ch = supabase().channel(channelName, { config: { broadcast: { self: false } } });
    ch.on("broadcast", { event: "msg" }, ({ payload }) => handler.current(payload as T));
    ch.subscribe((status) => setConnected(status === "SUBSCRIBED"));
    channelRef.current = ch;
    return () => {
      setConnected(false);
      supabase().removeChannel(ch);
      channelRef.current = null;
    };
  }, [channelName]);

  const send = useCallback((msg: T) => {
    channelRef.current?.send({ type: "broadcast", event: "msg", payload: msg });
  }, []);

  return { send, connected };
}
