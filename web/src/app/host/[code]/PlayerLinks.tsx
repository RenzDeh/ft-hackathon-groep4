"use client";

import { useEffect } from "react";
import { useChannel } from "@/lib/realtime";
import { channels, type GameMessage } from "@/lib/types";

export type SendToPlayer = (msg: GameMessage) => boolean;

function ignore() {}

/** One private channel per player, so the host can send things only that player may see. Renders nothing. */
export function PlayerLinks({
  code,
  playerIds,
  onChange,
}: {
  code: string;
  playerIds: string[];
  onChange: (playerId: string, send: SendToPlayer | null) => void;
}) {
  return playerIds.map((id) => <PlayerLink key={id} code={code} playerId={id} onChange={onChange} />);
}

function PlayerLink({
  code,
  playerId,
  onChange,
}: {
  code: string;
  playerId: string;
  onChange: (playerId: string, send: SendToPlayer | null) => void;
}) {
  const { send, connected, players } = useChannel(channels.player(code, playerId), ignore);
  // Only "online" once the phone itself is on its channel; otherwise the message would be lost.
  const online = connected && players.some((p) => p.id === playerId);

  useEffect(() => {
    onChange(playerId, online ? send : null);
    return () => onChange(playerId, null);
  }, [playerId, online, send, onChange]);

  return null;
}
