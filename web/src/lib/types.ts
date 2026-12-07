import { z } from "zod";

export const DEMO_SWARM_ID = "00000000-0000-0000-0000-000000000001";

export const channels = {
  game: (code: string) => `game:${code}`,
  host: (code: string) => `game:${code}:host`,
  player: (code: string, playerId: string) => `game:${code}:player:${playerId}`,
  swarm: (swarmId: string) => `swarm:${swarmId}`,
};

export const gameModeSchema = z.enum(["skribbl", "repeat", "live_follow"]);
export type GameMode = z.infer<typeof gameModeSchema>;

export const gamePhaseSchema = z.enum(["lobby", "choosing_word", "drawing", "round_end", "game_over"]);
export type GamePhase = z.infer<typeof gamePhaseSchema>;

/** Where the drones fly: a room (the ceiling limits the drawing board) or the open sky. */
export const playAreaSchema = z.enum(["indoor", "outdoor"]);
export type PlayArea = z.infer<typeof playAreaSchema>;

export const CEILING_MIN = 2;
export const CEILING_MAX = 10;
export const ceilingHeightSchema = z.number().min(CEILING_MIN).max(CEILING_MAX);

/** At most this many drones draw: the board grows with them (stageFor in swarm.ts). */
export const MAX_DRONES = 500;

export const gameSettingsSchema = z.object({
  mode: gameModeSchema,
  swarmId: z.guid(),
  /** Drones that draw (virtual), so the drawer's ink. Reserves and the real drone come on top. */
  droneCount: z.number().int().min(1).max(MAX_DRONES),
  /** Missing in a game saved before play areas existed: indoor with a 10 m ceiling. */
  area: playAreaSchema.default("indoor"),
  /** Indoor only; null outdoors. */
  ceilingHeight: ceilingHeightSchema.nullable().default(CEILING_MAX),
  rounds: z.number().int().min(1).max(10),
  drawTimeSeconds: z.number().int().min(20).max(240),
  chooseTimeSeconds: z.number().int().min(5).max(60),
});
export type GameSettings = z.infer<typeof gameSettingsSchema>;

export const playerSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(20),
});
export type Player = z.infer<typeof playerSchema>;

export const presenceSchema = playerSchema.extend({
  role: z.enum(["host", "player"]),
  /**
   * Host only, on `swarm:{swarmId}`: the stage of its game (like start_round), so /admin/sim shows the game in
   * the right place at once, also after a refresh or in the lobby, without waiting for the next round.
   */
  area: playAreaSchema.optional(),
  ceilingHeight: ceilingHeightSchema.nullable().optional(),
  droneCount: z.number().int().min(1).max(MAX_DRONES).optional(),
  /** Host only, on `swarm:{swarmId}`: the game mode (Repeat flies a bigger board), so a new mode shows before the next round. */
  mode: gameModeSchema.optional(),
});
export type PresencePlayer = z.infer<typeof presenceSchema>;

export const scoreSchema = z.object({
  playerId: z.string().min(1),
  score: z.number().int().min(0),
});
export type Score = z.infer<typeof scoreSchema>;

export const pointSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});
export type Point = z.infer<typeof pointSchema>;

export const strokeSchema = z.object({
  id: z.string().min(1),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  points: z.array(pointSchema),
});
export type Stroke = z.infer<typeof strokeSchema>;

export const vec3Schema = z.tuple([z.number(), z.number(), z.number()]);
export type Vec3 = z.infer<typeof vec3Schema>;

export const droneTypeSchema = z.enum(["virtual", "real"]);
export type DroneType = z.infer<typeof droneTypeSchema>;

export const swarmSchema = z.object({
  id: z.guid(),
  name: z.string().min(1),
  bridge_id: z.string().nullable(),
  created_at: z.string(),
});
export type Swarm = z.infer<typeof swarmSchema>;

export const droneSchema = z.object({
  id: z.guid(),
  swarm_id: z.guid(),
  name: z.string().min(1),
  type: droneTypeSchema,
  uri: z.string().nullable(),
  created_at: z.string(),
});
export type Drone = z.infer<typeof droneSchema>;

export const droneLogLevelSchema = z.enum(["info", "warn", "error"]);
export const droneLogTypeSchema = z.enum([
  "connected",
  "disconnected",
  "low_battery",
  "crash",
  "takeover",
  "emergency_stop",
  "command",
]);

export const droneLogSchema = z.object({
  id: z.number().int(),
  swarm_id: z.guid(),
  drone_id: z.guid().nullable(),
  level: droneLogLevelSchema,
  type: z.union([droneLogTypeSchema, z.string()]),
  message: z.string().nullable(),
  data: z.record(z.string(), z.unknown()).nullable(),
  created_at: z.string(),
});
export type DroneLog = z.infer<typeof droneLogSchema>;

export const droneStatusSchema = z.enum(["standby", "flying", "landed", "crashed", "disconnected"]);
export type DroneStatus = z.infer<typeof droneStatusSchema>;

export const playerJoinSchema = z.object({
  type: z.literal("player_join"),
  player: playerSchema,
});

export const startRoundSchema = z.object({
  type: z.literal("start_round"),
  round: z.number().int().min(1),
  totalRounds: z.number().int().min(1),
  drawerId: z.string().min(1),
  chooseEndsAt: z.number(),
  wordOptions: z.array(z.string()).length(3).optional(),
  /** Drones in this game = how much ink the drawer has. */
  droneCount: z.number().int().min(1).max(MAX_DRONES),
  /** Where the drones fly: with droneCount it sets the board size, so the ink (stageFor in swarm.ts). Missing: indoor, 10 m. */
  area: playAreaSchema.optional(),
  ceilingHeight: ceilingHeightSchema.nullable().optional(),
  /** Game mode: Repeat gives the drawer one path. Missing means skribbl. */
  mode: gameModeSchema.optional(),
});

export const wordChosenByDrawerSchema = z.object({
  type: z.literal("word_chosen"),
  drawerId: z.string().min(1),
  word: z.string().min(1),
});

export const wordChosenPublicSchema = z.object({
  type: z.literal("word_chosen"),
  drawerId: z.string().min(1),
  hint: z.string(),
  drawEndsAt: z.number(),
});

export const wordChosenSchema = z.union([wordChosenByDrawerSchema, wordChosenPublicSchema]);

export const strokeMessageSchema = z.object({
  type: z.literal("stroke"),
  drawerId: z.string().min(1),
  strokeId: z.string().min(1),
  color: strokeSchema.shape.color,
  points: z.array(pointSchema).min(1).max(200),
  done: z.boolean(),
});

/** Undo: the drawer took back one stroke. */
export const strokeRemovedSchema = z.object({
  type: z.literal("stroke_removed"),
  drawerId: z.string().min(1),
  strokeId: z.string().min(1),
});

/** Clear: the drawer wiped the whole drawing. */
export const canvasClearedSchema = z.object({
  type: z.literal("canvas_cleared"),
  drawerId: z.string().min(1),
});

/** Done: the drawing is finished, the drones start flying the shape. No more strokes after this. */
export const drawingDoneSchema = z.object({
  type: z.literal("drawing_done"),
  drawerId: z.string().min(1),
});

export const guessSchema = z.object({
  type: z.literal("guess"),
  playerId: z.string().min(1),
  text: z.string().trim().min(1).max(50),
  verdict: z.enum(["wrong", "close"]).optional(),
});

export const correctGuessSchema = z.object({
  type: z.literal("correct_guess"),
  playerId: z.string().min(1),
  points: z.number().int().min(0),
  scores: z.array(scoreSchema),
});

export const roundEndSchema = z.object({
  type: z.literal("round_end"),
  round: z.number().int().min(1),
  word: z.string(),
  reason: z.enum(["time_up", "all_guessed", "drawer_left", "emergency_stop"]),
  scores: z.array(scoreSchema),
  gameOver: z.boolean(),
});

export const droneCommandSchema = z.object({
  type: z.literal("drone_command"),
  swarmId: z.guid(),
  droneId: z.guid(),
  command: z.discriminatedUnion("name", [
    z.object({ name: z.literal("goTo"), position: vec3Schema }),
    z.object({ name: z.literal("land") }),
    z.object({ name: z.literal("setLed"), color: strokeSchema.shape.color }),
  ]),
});

export const droneTelemetrySchema = z.object({
  type: z.literal("drone_telemetry"),
  swarmId: z.guid(),
  droneId: z.guid(),
  status: droneStatusSchema,
  position: vec3Schema,
  battery: z.number().min(0),
  rssi: z.number().optional(),
});

export const emergencyStopSchema = z.object({
  type: z.literal("emergency_stop"),
  swarmId: z.guid(),
  reason: z.string().optional(),
});

export const gameMessageSchema = z.union([
  playerJoinSchema,
  startRoundSchema,
  wordChosenSchema,
  strokeMessageSchema,
  strokeRemovedSchema,
  canvasClearedSchema,
  drawingDoneSchema,
  guessSchema,
  correctGuessSchema,
  roundEndSchema,
  emergencyStopSchema,
]);

export const swarmMessageSchema = z.union([droneCommandSchema, droneTelemetrySchema, emergencyStopSchema]);

export type PlayerJoinMessage = z.infer<typeof playerJoinSchema>;
export type StartRoundMessage = z.infer<typeof startRoundSchema>;
export type WordChosenByDrawerMessage = z.infer<typeof wordChosenByDrawerSchema>;
export type WordChosenPublicMessage = z.infer<typeof wordChosenPublicSchema>;
export type WordChosenMessage = z.infer<typeof wordChosenSchema>;
export type StrokeMessage = z.infer<typeof strokeMessageSchema>;
export type StrokeRemovedMessage = z.infer<typeof strokeRemovedSchema>;
export type CanvasClearedMessage = z.infer<typeof canvasClearedSchema>;
export type DrawingDoneMessage = z.infer<typeof drawingDoneSchema>;
export type GuessMessage = z.infer<typeof guessSchema>;
export type CorrectGuessMessage = z.infer<typeof correctGuessSchema>;
export type RoundEndMessage = z.infer<typeof roundEndSchema>;
export type DroneCommandMessage = z.infer<typeof droneCommandSchema>;
export type DroneTelemetryMessage = z.infer<typeof droneTelemetrySchema>;
export type EmergencyStopMessage = z.infer<typeof emergencyStopSchema>;
export type GameMessage = z.infer<typeof gameMessageSchema>;
export type SwarmMessage = z.infer<typeof swarmMessageSchema>;
export type MessageType = GameMessage["type"] | SwarmMessage["type"];

export function parseGameMessage(raw: unknown): GameMessage | null {
  const result = gameMessageSchema.safeParse(raw);
  return result.success ? result.data : null;
}

export function parseSwarmMessage(raw: unknown): SwarmMessage | null {
  const result = swarmMessageSchema.safeParse(raw);
  return result.success ? result.data : null;
}

export type GameState = {
  code: string;
  phase: GamePhase;
  settings: GameSettings;
  players: Player[];
  scores: Score[];
  round: number;
  drawerOrder: string[];
  drawerId: string | null;
  wordOptions: string[];
  word: string | null;
  usedWords: string[];
  strokes: Stroke[];
  /** The drawer tapped Done: the shape is final and the drones fly it. */
  drawingDone: boolean;
  correctGuessers: string[];
  roundStartedAt: number | null;
  chooseEndsAt: number | null;
  drawEndsAt: number | null;
};
