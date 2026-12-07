"use client";

import { useState } from "react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SUPABASE_CONFIGURED } from "@/lib/supabase";

/** Realtime status on the host screen, in words. */
export function ConnectionBadge({ connected }: { connected: boolean }) {
  // Once connected, losing it is a reconnect, not a first connect: say so.
  const [wasConnected, setWasConnected] = useState(false);
  if (connected && !wasConnected) setWasConnected(true);
  if (!SUPABASE_CONFIGURED) return <StatusBadge tone="danger">No connection</StatusBadge>;
  if (connected) return <StatusBadge tone="success">Connected</StatusBadge>;
  return wasConnected ? <StatusBadge tone="warning">Reconnecting…</StatusBadge> : <StatusBadge>Connecting…</StatusBadge>;
}
