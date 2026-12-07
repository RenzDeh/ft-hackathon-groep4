import { z } from "zod";
import { getOrCreatePlayerId } from "@/lib/game";
import { playerSchema, type Player } from "@/lib/types";

const NAME_KEY = "dronedraw:player-name";
const JOINED_KEY = "dronedraw:joined-game";

const joinedSchema = z.object({ code: z.string(), player: playerSchema });

/** The name you used last time, to prefill the form. */
export function loadPlayerName(): string {
  try {
    return window.localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

/** The player you are in this game, if you already joined it on this device (survives a reload). */
export function loadJoined(code: string): Player | null {
  try {
    const raw = window.localStorage.getItem(JOINED_KEY);
    if (!raw) return null;
    const parsed = joinedSchema.safeParse(JSON.parse(raw));
    return parsed.success && parsed.data.code === code ? parsed.data.player : null;
  } catch {
    return null;
  }
}

export function saveJoined(code: string, name: string): Player {
  const player: Player = { id: getOrCreatePlayerId(), name };
  try {
    window.localStorage.setItem(NAME_KEY, name);
    window.localStorage.setItem(JOINED_KEY, JSON.stringify({ code, player }));
  } catch {
    // Private mode: you stay joined until you reload.
  }
  return player;
}

export function clearJoined() {
  try {
    window.localStorage.removeItem(JOINED_KEY);
  } catch {
    // Nothing stored.
  }
}
