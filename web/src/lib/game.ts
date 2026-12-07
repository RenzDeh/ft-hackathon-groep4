import { DEMO_SWARM_ID, playerSchema, type GameSettings, type GameState, type Player } from "./types";

export const GAME_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const GAME_CODE_LENGTH = 5;
export const MAX_PLAYERS = 12;

const PLAYER_ID_KEY = "drone-draw:player-id";

export const defaultSettings: GameSettings = {
  mode: "skribbl",
  swarmId: DEMO_SWARM_ID,
  droneCount: 50,
  rounds: 3,
  drawTimeSeconds: 80,
  chooseTimeSeconds: 15,
};

export function generateGameCode(random: () => number = Math.random): string {
  let code = "";
  for (let i = 0; i < GAME_CODE_LENGTH; i++) {
    code += GAME_CODE_ALPHABET[Math.floor(random() * GAME_CODE_ALPHABET.length)];
  }
  return code;
}

export function normalizeGameCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, GAME_CODE_LENGTH);
}

export function isValidGameCode(code: string): boolean {
  return code.length === GAME_CODE_LENGTH && [...code].every((c) => GAME_CODE_ALPHABET.includes(c));
}

export function joinPath(code: string): string {
  return `/play/${code}`;
}

export function joinUrl(code: string, origin: string): string {
  return new URL(joinPath(code), origin).toString();
}

export function createGame(code: string, settings: Partial<GameSettings> = {}): GameState {
  return {
    code,
    phase: "lobby",
    settings: { ...defaultSettings, ...settings },
    players: [],
    scores: [],
    round: 0,
    drawerOrder: [],
    drawerId: null,
    wordOptions: [],
    word: null,
    usedWords: [],
    strokes: [],
    correctGuessers: [],
    roundStartedAt: null,
    chooseEndsAt: null,
    drawEndsAt: null,
  };
}

export function normalizePlayerName(name: string): string {
  return name.replace(/\s+/g, " ").trim().slice(0, 20).trim();
}

export function isNameTaken(players: Pick<Player, "id" | "name">[], name: string, ownId?: string): boolean {
  const wanted = normalizePlayerName(name).toLowerCase();
  return players.some((p) => p.id !== ownId && p.name.toLowerCase() === wanted);
}

function uniqueName(players: Player[], name: string, ownId: string): string {
  if (!isNameTaken(players, name, ownId)) return name;
  for (let n = 2; ; n++) {
    const suffix = ` ${n}`;
    const candidate = `${name.slice(0, 20 - suffix.length).trim()}${suffix}`;
    if (!isNameTaken(players, candidate, ownId)) return candidate;
  }
}

export type JoinResult =
  | { ok: true; state: GameState; player: Player; rejoined: boolean }
  | { ok: false; state: GameState; reason: "invalid_name" | "game_full" };

export function addPlayer(state: GameState, input: Player): JoinResult {
  const parsed = playerSchema.safeParse({ id: input.id, name: normalizePlayerName(input.name) });
  if (!parsed.success) return { ok: false, state, reason: "invalid_name" };

  const existing = state.players.find((p) => p.id === parsed.data.id);
  if (existing) return { ok: true, state, player: existing, rejoined: true };

  if (state.players.length >= MAX_PLAYERS) return { ok: false, state, reason: "game_full" };

  const player: Player = { id: parsed.data.id, name: uniqueName(state.players, parsed.data.name, parsed.data.id) };
  return {
    ok: true,
    rejoined: false,
    player,
    state: {
      ...state,
      players: [...state.players, player],
      scores: [...state.scores, { playerId: player.id, score: 0 }],
      drawerOrder: [...state.drawerOrder, player.id],
    },
  };
}

export function removePlayer(state: GameState, playerId: string): GameState {
  if (state.phase !== "lobby") return state;
  return {
    ...state,
    players: state.players.filter((p) => p.id !== playerId),
    scores: state.scores.filter((s) => s.playerId !== playerId),
    drawerOrder: state.drawerOrder.filter((id) => id !== playerId),
  };
}

export function getOrCreatePlayerId(): string {
  const id = window.localStorage.getItem(PLAYER_ID_KEY);
  if (id) return id;
  const created = window.crypto.randomUUID();
  window.localStorage.setItem(PLAYER_ID_KEY, created);
  return created;
}
