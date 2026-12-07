import { z } from "zod";
import { gameModeSchema, gameSettingsSchema } from "@/lib/types";
import { CEILING_MAX, CEILING_MIN } from "./droneCapacity";

export const hostSetupSchema = z.object({
  hostName: z.string().trim().min(1).max(20),
  mode: gameModeSchema,
  swarmId: z.string().uuid().nullable(),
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

export function loadHostGame(code: string): HostGame | null {
  try {
    const raw = localStorage.getItem(gameKey(code));
    if (!raw) return null;
    const result = hostGameSchema.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
