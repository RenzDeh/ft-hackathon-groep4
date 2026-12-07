import {
  DEMO_SWARM_ID,
  type Drone,
  type DroneLog,
  type DroneTelemetryMessage,
  type GameMessage,
  type GameSettings,
  type GameState,
  type Player,
  type Score,
  type Stroke,
  type Swarm,
} from "./types";

const MOCK_CREATED_AT = "2026-12-07T09:00:00.000Z";
const MOCK_NOW = 1_796_634_000_000;

export const mockCode = "DRAW4";

export const mockWords = [
  "circle",
  "square",
  "triangle",
  "diamond",
  "star",
  "heart",
  "arrow",
  "spiral",
  "smiley",
  "sun",
  "house",
  "fish",
];

export const mockPlayers: Player[] = [
  { id: "p1", name: "Rune" },
  { id: "p2", name: "Lars" },
  { id: "p3", name: "Abdullah" },
  { id: "p4", name: "Renz" },
];

export const mockScores: Score[] = [
  { playerId: "p1", score: 0 },
  { playerId: "p2", score: 120 },
  { playerId: "p3", score: 90 },
  { playerId: "p4", score: 40 },
];

export const mockSettings: GameSettings = {
  mode: "skribbl",
  swarmId: DEMO_SWARM_ID,
  droneCount: 44,
  area: "indoor",
  ceilingHeight: 10,
  rounds: 3,
  drawTimeSeconds: 80,
  chooseTimeSeconds: 15,
};

export const mockSwarm: Swarm = {
  id: DEMO_SWARM_ID,
  name: "Demo swarm",
  bridge_id: "bridge-1",
  created_at: MOCK_CREATED_AT,
};

export const mockDrones: Drone[] = Array.from({ length: 50 }, (_, i) => {
  const n = i + 1;
  return {
    id: `00000000-0000-0000-0001-${String(n).padStart(12, "0")}`,
    swarm_id: DEMO_SWARM_ID,
    name: `Drone ${n}`,
    type: n === 1 ? "real" : "virtual",
    uri: n === 1 ? "radio://0/80/2M/E7E7E7E7E1" : null,
    created_at: MOCK_CREATED_AT,
  };
});

/** The same swarm as supabase/migrations/0002_outdoor_swarm.sql: 300 virtual drones for a detailed drawing outdoors. */
export const OUTDOOR_SWARM_ID = "00000000-0000-0000-0000-000000000002";

export const mockOutdoorSwarm: Swarm = {
  id: OUTDOOR_SWARM_ID,
  name: "Outdoor show swarm",
  bridge_id: null,
  created_at: MOCK_CREATED_AT,
};

export const mockOutdoorDrones: Drone[] = Array.from({ length: 300 }, (_, i) => {
  const n = i + 1;
  return {
    id: `00000000-0000-0000-0002-${String(n).padStart(12, "0")}`,
    swarm_id: OUTDOOR_SWARM_ID,
    name: `Drone ${n}`,
    type: "virtual",
    uri: null,
    created_at: MOCK_CREATED_AT,
  };
});

/** The same swarms as supabase/migrations/0003_sized_swarms.sql: 50, 100 and 200 virtual drones, no bridge. */
export const mockSizedSwarms: { swarm: Swarm; drones: Drone[] }[] = [
  { tag: 3, size: 50 },
  { tag: 4, size: 100 },
  { tag: 5, size: 200 },
].map(({ tag, size }) => {
  const id = `00000000-0000-0000-0000-${String(tag).padStart(12, "0")}`;
  return {
    swarm: { id, name: `Swarm ${size}`, bridge_id: null, created_at: MOCK_CREATED_AT },
    drones: Array.from({ length: size }, (_, i) => {
      const n = i + 1;
      return {
        id: `00000000-0000-0000-${String(tag).padStart(4, "0")}-${String(n).padStart(12, "0")}`,
        swarm_id: id,
        name: `Drone ${n}`,
        type: "virtual",
        uri: null,
        created_at: MOCK_CREATED_AT,
      };
    }),
  };
});

/** The mock swarms with their drones: what the app shows without Supabase. */
export const mockSwarms: { swarm: Swarm; drones: Drone[] }[] = [
  { swarm: mockSwarm, drones: mockDrones },
  { swarm: mockOutdoorSwarm, drones: mockOutdoorDrones },
  ...mockSizedSwarms,
];

export const mockStrokes: Stroke[] = [
  {
    id: "s1",
    color: "#1e88e5",
    points: [
      { x: 0.25, y: 0.8 },
      { x: 0.25, y: 0.45 },
      { x: 0.75, y: 0.45 },
      { x: 0.75, y: 0.8 },
      { x: 0.25, y: 0.8 },
    ],
  },
  {
    id: "s2",
    color: "#e53935",
    points: [
      { x: 0.2, y: 0.47 },
      { x: 0.5, y: 0.2 },
      { x: 0.8, y: 0.47 },
    ],
  },
  {
    id: "s3",
    color: "#fdd835",
    points: [
      { x: 0.45, y: 0.8 },
      { x: 0.45, y: 0.62 },
      { x: 0.55, y: 0.62 },
      { x: 0.55, y: 0.8 },
    ],
  },
];

export const mockGameState: GameState = {
  code: mockCode,
  phase: "drawing",
  settings: mockSettings,
  players: mockPlayers,
  scores: mockScores,
  round: 1,
  drawerOrder: mockPlayers.map((p) => p.id),
  drawerId: "p1",
  wordOptions: ["house", "rocket", "fish"],
  word: "house",
  usedWords: ["house"],
  strokes: mockStrokes,
  drawingDone: false,
  correctGuessers: ["p2"],
  roundStartedAt: MOCK_NOW,
  chooseEndsAt: MOCK_NOW + 15_000,
  drawEndsAt: MOCK_NOW + 95_000,
};

export const mockLobbyState: GameState = {
  ...mockGameState,
  phase: "lobby",
  scores: mockPlayers.map((p) => ({ playerId: p.id, score: 0 })),
  round: 0,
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

export const mockMessages: GameMessage[] = [
  { type: "player_join", player: mockPlayers[1] },
  {
    type: "start_round",
    round: 1,
    totalRounds: 3,
    drawerId: "p1",
    chooseEndsAt: MOCK_NOW + 15_000,
    droneCount: mockSettings.droneCount,
    mode: mockSettings.mode,
  },
  { type: "word_chosen", drawerId: "p1", hint: "_ _ _ _ _", drawEndsAt: MOCK_NOW + 95_000 },
  {
    type: "stroke",
    drawerId: "p1",
    strokeId: "s1",
    color: "#1e88e5",
    points: mockStrokes[0].points,
    done: true,
  },
  { type: "guess", playerId: "p3", text: "home", verdict: "wrong" },
  { type: "correct_guess", playerId: "p2", points: 120, scores: mockScores },
  { type: "round_end", round: 1, word: "house", reason: "time_up", scores: mockScores, gameOver: false },
];

export const mockTelemetry: DroneTelemetryMessage[] = mockDrones.map((d, i) => ({
  type: "drone_telemetry",
  swarmId: DEMO_SWARM_ID,
  droneId: d.id,
  status: "standby",
  position: [(i % 10) * 0.5, Math.floor(i / 10) * 0.5, 0],
  battery: 4.1 - (i % 7) * 0.1,
}));

export const mockDroneLogs: DroneLog[] = [
  {
    id: 1,
    swarm_id: DEMO_SWARM_ID,
    drone_id: null,
    level: "info",
    type: "connected",
    message: "Bridge bridge-1 connected",
    data: null,
    created_at: MOCK_CREATED_AT,
  },
  {
    id: 2,
    swarm_id: DEMO_SWARM_ID,
    drone_id: mockDrones[6].id,
    level: "warn",
    type: "low_battery",
    message: "Drone 7 battery almost empty",
    data: { battery: 3.1 },
    created_at: MOCK_CREATED_AT,
  },
];
