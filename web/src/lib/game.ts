import { z } from "zod";
import { mockWords } from "./mocks";
import { supabase } from "./supabase";
import { maxDrawingDrones } from "./swarm";
import {
  DEMO_SWARM_ID,
  gameSettingsSchema,
  playerSchema,
  type GameMessage,
  type GameMode,
  type GameSettings,
  type GameState,
  type Player,
  type RoundEndMessage,
  type Score,
  type StrokeMessage,
} from "./types";

export const GAME_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const GAME_CODE_LENGTH = 5;
export const MAX_PLAYERS = 18;
export const MIN_PLAYERS = 2;
export const ROUND_END_SECONDS = 6;

const PLAYER_ID_KEY = "drone-draw:player-id";

export const defaultSettings: GameSettings = {
  mode: "skribbl",
  swarmId: DEMO_SWARM_ID,
  droneCount: 44,
  area: "indoor",
  ceilingHeight: 10,
  rounds: 3,
  drawTimeSeconds: 80,
  chooseTimeSeconds: 15,
};

export const MIN_DRONES_SKRIBBL = 10;
export const MAX_DRONES_FOLLOW = 10;

export function droneLimits(mode: GameMode, swarmSize: number): { min: number; max: number } {
  const max = mode === "skribbl" ? swarmSize : Math.min(MAX_DRONES_FOLLOW, swarmSize);
  const min = mode === "skribbl" ? MIN_DRONES_SKRIBBL : 1;
  return { min, max };
}

export function clampDroneCount(mode: GameMode, requested: number, swarmSize: number): number {
  const { max } = droneLimits(mode, swarmSize);
  return Math.max(0, Math.min(Math.floor(requested), max));
}

export type SettingsCheck = { ok: true; settings: GameSettings } | { ok: false; errors: string[] };

/** swarmSize: the drones that can draw (virtual, without reserves). The play area caps it too (swarm.ts). */
export function checkSettings(input: Partial<GameSettings>, swarmSize: number): SettingsCheck {
  const merged = { ...defaultSettings, ...input };
  swarmSize = Math.min(swarmSize, maxDrawingDrones(merged.area, merged.ceilingHeight));
  const parsed = gameSettingsSchema.safeParse({
    ...merged,
    droneCount: clampDroneCount(merged.mode, merged.droneCount, swarmSize),
  });
  if (!parsed.success) {
    return { ok: false, errors: parsed.error.issues.map((i) => `${i.path.join(".") || "settings"}: ${i.message}`) };
  }
  const { min } = droneLimits(parsed.data.mode, swarmSize);
  if (parsed.data.droneCount < min) {
    return { ok: false, errors: [`droneCount: ${parsed.data.mode} needs at least ${min} drones, only ${parsed.data.droneCount} available`] };
  }
  return { ok: true, settings: parsed.data };
}

export function secondsLeft(endsAt: number | null, now: number = Date.now()): number {
  if (endsAt === null) return 0;
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

export function generateGameCode(length = GAME_CODE_LENGTH): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => GAME_CODE_ALPHABET[byte % GAME_CODE_ALPHABET.length]).join("");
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
    drawingDone: false,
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

/** crypto.randomUUID only exists on https and localhost; a phone on http://<laptop-ip>:3000 has getRandomValues only. */
export function randomId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function getOrCreatePlayerId(): string {
  const id = window.localStorage.getItem(PLAYER_ID_KEY);
  if (id) return id;
  const created = randomId();
  window.localStorage.setItem(PLAYER_ID_KEY, created);
  return created;
}

export type Outgoing = { to: "all" | { playerId: string }; message: GameMessage };
export type Step = { state: GameState; outgoing: Outgoing[] };

const done = (state: GameState, outgoing: Outgoing[] = []): Step => ({ state, outgoing });

export function wordHint(word: string): string {
  return word
    .split(" ")
    .map((part) => [...part].map(() => "_").join(" "))
    .join("   ");
}

const wordRowsSchema = z.array(z.object({ word: z.string().trim().min(1) }));

export type WordPool = { words: string[]; source: "database" | "fallback" };

export async function loadWordPool(): Promise<WordPool> {
  try {
    const { data, error } = await supabase().from("words").select("word");
    if (error) throw error;
    const rows = wordRowsSchema.parse(data);
    const words = [...new Set(rows.map((r) => r.word.toLowerCase()))];
    if (words.length < 3) throw new Error("Not enough words in the database");
    return { words, source: "database" };
  } catch (error) {
    console.warn("Word list from Supabase unavailable, using fallback list", error);
    return { words: [...mockWords], source: "fallback" };
  }
}

export function pickWordOptions(pool: string[], used: string[], random: () => number = Math.random): string[] {
  const fresh = pool.filter((w) => !used.includes(w));
  const source = fresh.length >= 3 ? [...fresh] : [...pool];
  const picked: string[] = [];
  while (picked.length < 3 && source.length > 0) {
    picked.push(source.splice(Math.floor(random() * source.length), 1)[0]);
  }
  return picked;
}

export function addPoints(scores: Score[], playerId: string, points: number): Score[] {
  const found = scores.some((s) => s.playerId === playerId);
  const next = found ? scores : [...scores, { playerId, score: 0 }];
  return next.map((s) => (s.playerId === playerId ? { ...s, score: s.score + points } : s));
}

export function sortedScores(scores: Score[]): Score[] {
  return [...scores].sort((a, b) => b.score - a.score);
}

export function guesserIds(state: GameState): string[] {
  return state.players.map((p) => p.id).filter((id) => id !== state.drawerId);
}

export function canStartGame(state: GameState): boolean {
  return state.phase === "lobby" && state.players.length >= MIN_PLAYERS;
}

function isLastTurn(state: GameState): boolean {
  const index = state.drawerOrder.indexOf(state.drawerId ?? "");
  return state.round >= state.settings.rounds && index === state.drawerOrder.length - 1;
}

function startTurn(state: GameState, drawerId: string, round: number, wordPool: string[], now: number): Step {
  const wordOptions = pickWordOptions(wordPool, state.usedWords);
  const chooseEndsAt = now + state.settings.chooseTimeSeconds * 1000;
  const next: GameState = {
    ...state,
    phase: "choosing_word",
    round,
    drawerId,
    wordOptions,
    word: null,
    strokes: [],
    drawingDone: false,
    correctGuessers: [],
    roundStartedAt: now,
    chooseEndsAt,
    drawEndsAt: null,
  };
  const base = {
    type: "start_round" as const,
    round,
    totalRounds: state.settings.rounds,
    drawerId,
    chooseEndsAt,
    droneCount: state.settings.droneCount,
    mode: state.settings.mode,
    // With droneCount this sets the board size, so the ink on the phone and the drawing in the sim.
    area: state.settings.area,
    ceilingHeight: state.settings.ceilingHeight,
  };
  return done(next, [
    { to: "all", message: base },
    { to: { playerId: drawerId }, message: { ...base, wordOptions } },
  ]);
}

export function startGame(state: GameState, wordPool: string[], now: number = Date.now()): Step {
  if (!canStartGame(state)) return done(state);
  const drawerOrder = state.players.map((p) => p.id);
  const scores = state.players.map((p) => ({ playerId: p.id, score: 0 }));
  return startTurn({ ...state, drawerOrder, scores, usedWords: [] }, drawerOrder[0], 1, wordPool, now);
}

function beginDrawing(state: GameState, word: string, now: number): Step {
  const drawEndsAt = now + state.settings.drawTimeSeconds * 1000;
  const next: GameState = {
    ...state,
    phase: "drawing",
    word,
    wordOptions: [],
    usedWords: [...state.usedWords, word],
    drawEndsAt,
  };
  return done(next, [
    { to: "all", message: { type: "word_chosen", drawerId: state.drawerId ?? "", hint: wordHint(word), drawEndsAt } },
  ]);
}

export function endRound(state: GameState, reason: RoundEndMessage["reason"]): Step {
  if (state.phase !== "choosing_word" && state.phase !== "drawing") return done(state);
  const gameOver = isLastTurn(state);
  const next: GameState = { ...state, phase: gameOver ? "game_over" : "round_end", wordOptions: [], chooseEndsAt: null, drawEndsAt: null };
  return done(next, [
    {
      to: "all",
      message: {
        type: "round_end",
        round: state.round,
        word: state.word ?? "",
        reason,
        scores: sortedScores(state.scores),
        gameOver,
      },
    },
  ]);
}

/**
 * An emergency stop ends the whole game, not only the turn: the drones stay down and every screen goes to the
 * final scores. Also between two turns (round_end), when the turn itself is already over.
 */
export function emergencyStop(state: GameState): Step {
  if (state.phase !== "choosing_word" && state.phase !== "drawing" && state.phase !== "round_end") return done(state);
  return done({ ...state, phase: "game_over", wordOptions: [], chooseEndsAt: null, drawEndsAt: null }, [
    {
      to: "all",
      message: {
        type: "round_end",
        round: state.round,
        word: state.word ?? "",
        reason: "emergency_stop",
        scores: sortedScores(state.scores),
        gameOver: true,
      },
    },
  ]);
}

export function nextTurn(state: GameState, wordPool: string[], now: number = Date.now()): Step {
  if (state.phase !== "round_end") return done(state);
  const index = state.drawerOrder.indexOf(state.drawerId ?? "");
  const wraps = index + 1 >= state.drawerOrder.length;
  const round = wraps ? state.round + 1 : state.round;
  if (round > state.settings.rounds) return done({ ...state, phase: "game_over" });
  return startTurn(state, state.drawerOrder[wraps ? 0 : index + 1], round, wordPool, now);
}

export function tick(state: GameState, now: number = Date.now()): Step {
  if (state.phase === "choosing_word" && state.chooseEndsAt !== null && now >= state.chooseEndsAt) {
    const word = state.wordOptions[Math.floor(Math.random() * state.wordOptions.length)];
    return word ? beginDrawing(state, word, now) : endRound(state, "time_up");
  }
  if (state.phase === "drawing" && state.drawEndsAt !== null && now >= state.drawEndsAt) {
    return endRound(state, "time_up");
  }
  return done(state);
}

export function guessPoints(state: GameState, now: number): number {
  if (state.drawEndsAt === null) return 0;
  const total = state.settings.drawTimeSeconds * 1000;
  const left = Math.max(0, state.drawEndsAt - now);
  return Math.max(50, Math.round((500 * left) / total));
}

export const DRAWER_POINTS_PER_GUESS = 50;

export function normalizeGuess(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length];
}

export type GuessVerdict = "correct" | "close" | "wrong";

export function checkGuess(text: string, word: string): GuessVerdict {
  const guess = normalizeGuess(text);
  const target = normalizeGuess(word);
  if (!guess) return "wrong";
  if (guess === target) return "correct";
  return target.length >= 3 && editDistance(guess, target) === 1 ? "close" : "wrong";
}

function handleGuess(state: GameState, playerId: string, text: string, now: number): Step {
  if (state.phase !== "drawing" || !state.word) return done(state);
  if (playerId === state.drawerId) return done(state);
  if (!state.players.some((p) => p.id === playerId)) return done(state);

  // Already guessed: keep chatting, but only with the others who know the word (and the drawer), like skribbl.io.
  if (state.correctGuessers.includes(playerId)) {
    const knowers = [...new Set([...state.correctGuessers, ...(state.drawerId ? [state.drawerId] : [])])];
    return done(
      state,
      knowers.map((id) => ({ to: { playerId: id }, message: { type: "guess", playerId, text, verdict: "wrong" } })),
    );
  }

  const verdict = checkGuess(text, state.word);
  if (verdict === "close") {
    // Everyone sees a normal guess; only the guesser hears that it was close.
    return done(state, [
      { to: "all", message: { type: "guess", playerId, text, verdict: "wrong" } },
      { to: { playerId }, message: { type: "guess", playerId, text, verdict: "close" } },
    ]);
  }
  if (verdict === "wrong") {
    return done(state, [{ to: "all", message: { type: "guess", playerId, text, verdict: "wrong" } }]);
  }

  const points = guessPoints(state, now);
  let scores = addPoints(state.scores, playerId, points);
  if (state.drawerId) scores = addPoints(scores, state.drawerId, DRAWER_POINTS_PER_GUESS);
  const next: GameState = { ...state, scores, correctGuessers: [...state.correctGuessers, playerId] };
  const outgoing: Outgoing[] = [
    { to: "all", message: { type: "correct_guess", playerId, points, scores: sortedScores(scores) } },
  ];

  const everyone = guesserIds(next).every((id) => next.correctGuessers.includes(id));
  if (!everyone) return done(next, outgoing);
  const ended = endRound(next, "all_guessed");
  return done(ended.state, [...outgoing, ...ended.outgoing]);
}

function handleStroke(state: GameState, msg: StrokeMessage): Step {
  if (state.phase !== "drawing" || msg.drawerId !== state.drawerId || state.drawingDone) return done(state);
  const existing = state.strokes.find((s) => s.id === msg.strokeId);
  const added = { id: msg.strokeId, color: msg.color, points: msg.points };
  const strokes = existing
    ? state.strokes.map((s) => (s.id === msg.strokeId ? { ...s, points: [...s.points, ...msg.points] } : s))
    : state.settings.mode === "repeat"
      ? [added]
      : [...state.strokes, added];
  return done({ ...state, strokes });
}

export function handleMessage(state: GameState, msg: GameMessage, now: number = Date.now()): Step {
  switch (msg.type) {
    case "player_join": {
      const result = addPlayer(state, msg.player);
      return done(result.state);
    }
    case "word_chosen": {
      if (!("word" in msg) || state.phase !== "choosing_word") return done(state);
      if (msg.drawerId !== state.drawerId || !state.wordOptions.includes(msg.word)) return done(state);
      return beginDrawing(state, msg.word, now);
    }
    case "stroke":
      return handleStroke(state, msg);
    case "stroke_removed":
    case "canvas_cleared":
    case "drawing_done": {
      if (state.phase !== "drawing" || msg.drawerId !== state.drawerId || state.drawingDone) return done(state);
      if (msg.type === "drawing_done") return done({ ...state, drawingDone: true });
      if (msg.type === "canvas_cleared") return done({ ...state, strokes: [] });
      return done({ ...state, strokes: state.strokes.filter((s) => s.id !== msg.strokeId) });
    }
    case "guess":
      return msg.verdict ? done(state) : handleGuess(state, msg.playerId, msg.text, now);
    case "emergency_stop":
      return emergencyStop(state);
    default:
      return done(state);
  }
}

export function gameReducer(state: GameState, msg: GameMessage, now: number = Date.now()): GameState {
  return handleMessage(state, msg, now).state;
}
