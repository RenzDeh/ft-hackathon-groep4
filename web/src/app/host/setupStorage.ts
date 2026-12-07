import { useMemo, useSyncExternalStore } from "react";
import { z } from "zod";
import { isValidGameCode, normalizeGameCode } from "@/lib/game";
import { gameModeSchema, gameSettingsSchema } from "@/lib/types";
import { CEILING_MAX, CEILING_MIN } from "./droneCapacity";

export const hostSetupSchema = z.object({
  hostName: z.string().trim().min(1).max(20),
  mode: gameModeSchema,
  swarmId: z.guid().nullable(),
  area: z.enum(["indoor", "outdoor"]),
  ceilingHeight: z.number().min(CEILING_MIN).max(CEILING_MAX),
  rounds: z.number().int().min(1).max(10),
  drawTimeSeconds: z.number().int().min(20).max(240),
});
export type HostSetup = z.infer<typeof hostSetupSchema>;

export const hostGameSchema = z.object({
  code: z.string(),
  hostName: hostSetupSchema.shape.hostName,
  area: hostSetupSchema.shape.area,
  ceilingHeight: hostSetupSchema.shape.ceilingHeight.nullable(),
  settings: gameSettingsSchema,
  createdAt: z.number(),
});
export type HostGame = z.infer<typeof hostGameSchema>;

export const defaultSetup: HostSetup = {
  hostName: "",
  mode: "skribbl",
  swarmId: null,
  area: "indoor",
  ceilingHeight: 3,
  rounds: 3,
  drawTimeSeconds: 80,
};

const SETUP_KEY = "dronedraw:host-setup";
const REUSE_PARAM = "code";

/** The setup for a game that already has players: creating it keeps this code, so the phones stay in. */
export function setupPath(code: string): string {
  return `/host?${REUSE_PARAM}=${encodeURIComponent(code)}`;
}

/** The code from `setupPath`, only if this screen hosts that game (client only). */
export function loadReuseCode(): string | null {
  const code = normalizeGameCode(new URLSearchParams(window.location.search).get(REUSE_PARAM) ?? "");
  return isValidGameCode(code) && loadHostGame(code) ? code : null;
}
const gameKey = (code: string) => `dronedraw:game:${code}`;

export function loadSetup(): HostSetup {
  try {
    const raw = localStorage.getItem(SETUP_KEY);
    if (!raw) return defaultSetup;
    const result = hostSetupSchema.partial().safeParse(JSON.parse(raw));
    return result.success ? { ...defaultSetup, ...result.data } : defaultSetup;
  } catch {
    return defaultSetup;
  }
}

export function saveSetup(setup: HostSetup) {
  localStorage.setItem(SETUP_KEY, JSON.stringify(setup));
}

export function saveHostGame(game: Omit<HostGame, "createdAt">) {
  const stored: HostGame = { ...game, createdAt: Date.now() };
  localStorage.setItem(gameKey(game.code), JSON.stringify(stored));
}

function parseHostGame(raw: string | null): HostGame | null {
  try {
    if (!raw) return null;
    const result = hostGameSchema.safeParse(JSON.parse(raw));
    if (!result.success) return null;
    // One play area: the setup's choice also goes into the game settings (a game saved before they had it).
    const { area, ceilingHeight } = result.data;
    return { ...result.data, settings: { ...result.data.settings, area, ceilingHeight } };
  } catch {
    return null;
  }
}

export function loadHostGame(code: string): HostGame | null {
  return parseHostGame(localStorage.getItem(gameKey(code)));
}

function subscribeStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

/**
 * The stored game, read again every time the screen shows: Next keeps a visited page alive (Activity), so after
 * Change game mode the lobby must notice the new settings. Null on the server.
 */
export function useHostGame(code: string): HostGame | null {
  const raw = useSyncExternalStore(subscribeStorage, () => localStorage.getItem(gameKey(code)), () => null);
  return useMemo(() => parseHostGame(raw), [raw]);
}
