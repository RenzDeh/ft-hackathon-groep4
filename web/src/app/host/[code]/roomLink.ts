"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { strokeSchema } from "@/lib/types";

/**
 * The link between the host screen and the room page (`/host/[code]/room`), the 3D sim that stands in for the
 * real room. Both run in the same browser (two windows, two screens), so a BroadcastChannel is enough: no
 * Supabase needed for it. These messages never leave the laptop, so they are not in lib/types.ts.
 */
const channelName = (code: string) => `dronedraw-room:${code}`;

/** Host -> room. `flying`: fly these strokes; `standby`: everyone home. */
const toRoomSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("state"),
    turn: z.string(),
    drones: z.enum(["flying", "standby"]),
    strokes: z.array(strokeSchema),
  }),
  z.object({ type: z.literal("emergency_stop"), reason: z.string() }),
  z.object({ type: z.literal("reset") }),
]);
export type ToRoom = z.infer<typeof toRoomSchema>;

const progressSchema = z.object({
  /** Drones holding a point of the drawing, and how many of them got there. */
  held: z.number().int().min(0),
  arrived: z.number().int().min(0),
  /** Drones in the air that should go home, out of how many left since the last "standby". */
  away: z.number().int().min(0),
  returning: z.number().int().min(0),
});
export type RoomProgress = z.infer<typeof progressSchema>;
export const NO_PROGRESS: RoomProgress = { held: 0, arrived: 0, away: 0, returning: 0 };

/**
 * Room -> host. `hello` asks for the current state; `progress` doubles as a heartbeat; `emergency_stop`: the stop
 * was pressed in the room (operator tab or space bar), so the host ends the round, also without Supabase.
 */
const toHostSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("hello") }),
  progressSchema.extend({ type: z.literal("progress") }),
  z.object({ type: z.literal("emergency_stop"), reason: z.string() }),
]);
type ToHost = z.infer<typeof toHostSchema>;

/** The room counts as open while it keeps sending progress. */
const ROOM_TIMEOUT_MS = 2000;
export const ROOM_HEARTBEAT_MS = 500;

/** A link between two tabs of this browser (host screen and room page), not Supabase: see useChannel in lib/realtime.ts for that. */
function useTabChannel<In, Out>(code: string, schema: z.ZodType<In>, onMessage: (msg: In) => void) {
  const channel = useRef<BroadcastChannel | null>(null);
  const handler = useRef(onMessage);
  useEffect(() => {
    handler.current = onMessage;
  });
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(channelName(code));
    ch.onmessage = (event) => {
      const result = schema.safeParse(event.data);
      if (result.success) handler.current(result.data);
    };
    channel.current = ch;
    return () => {
      ch.close();
      channel.current = null;
    };
  }, [code, schema]);
  return useCallback((msg: Out) => channel.current?.postMessage(msg), []);
}

/** Host side: what the room reports, whether it is open, and a way to tell it what to fly. */
export function useRoomLink(code: string, onHello: () => void, onEmergencyStop?: (reason: string) => void) {
  const [progress, setProgress] = useState<RoomProgress>(NO_PROGRESS);
  const [lastSeen, setLastSeen] = useState(0);
  const [open, setOpen] = useState(false);

  const send = useTabChannel<ToHost, ToRoom>(code, toHostSchema, (msg) => {
    if (msg.type === "hello") {
      onHello();
      return;
    }
    if (msg.type === "emergency_stop") {
      onEmergencyStop?.(msg.reason);
      return;
    }
    const { held, arrived, away, returning } = msg;
    setProgress((p) =>
      p.held === held && p.arrived === arrived && p.away === away && p.returning === returning
        ? p
        : { held, arrived, away, returning },
    );
    setLastSeen(Date.now());
  });

  useEffect(() => {
    const id = setInterval(() => setOpen(Date.now() - lastSeen < ROOM_TIMEOUT_MS), ROOM_HEARTBEAT_MS);
    return () => clearInterval(id);
  }, [lastSeen]);

  return { send, open, progress: open ? progress : NO_PROGRESS };
}

/** Room side: hears the host, reports progress. */
export function useHostLink(code: string, onMessage: (msg: ToRoom) => void) {
  const send = useTabChannel<ToRoom, ToHost>(code, toRoomSchema, onMessage);
  useEffect(() => {
    send({ type: "hello" });
  }, [send]);
  return send;
}

export function roomPath(code: string) {
  return `/host/${encodeURIComponent(code)}/room`;
}
