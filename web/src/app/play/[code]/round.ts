import type { ChatLine } from "@/components/game/Chat";
import type { GameMessage, GameMode, PlayArea, RoundEndMessage, Score, Stroke } from "@/lib/types";

/** What a phone knows about the current turn. Only the drawer ever gets `wordOptions` and `word`. */
export type PhoneRound = {
  round: number;
  totalRounds: number;
  drawerId: string;
  phase: "choosing" | "drawing" | "round_end";
  chooseEndsAt: number;
  chooseSeconds: number;
  wordOptions: string[];
  word: string | null;
  hint: string | null;
  drawEndsAt: number | null;
  drawSeconds: number;
  endWord: string | null;
  strokes: Stroke[];
  /** Drones in the game = the drawer's ink. */
  droneCount: number;
  /** Where the drones fly: with droneCount it sets the board, so the ink (stageFor in swarm.ts). Missing: indoor, 10 m. */
  area?: PlayArea;
  ceilingHeight?: number | null;
  /** Missing in a turn saved before modes existed: that is skribbl. */
  mode?: GameMode;
  drawingDone: boolean;
  scores: Score[];
  /** Scores when this turn started: the end screen shows what each player got this round. */
  startScores: Score[];
  /** Why the round ended (round_end); null while it runs. */
  endReason: RoundEndMessage["reason"] | null;
  /** The last round_end said the game is over. */
  gameOver: boolean;
  /** When the last round_end arrived (null while the round runs): the game-over screen follows a few seconds later. */
  endedAt: number | null;
  guessedIds: string[];
  /** Points each player got this round (for "You got it! +120"). */
  gains: Record<string, number>;
  /** Last thing each player said, shown ±3 s as a bubble next to their name. */
  bubbles: Record<string, { id: string; text: string }>;
  /** Chat lines with player ids; the screen fills in the names. */
  feed: (Omit<ChatLine, "name"> & { playerId?: string })[];
};

const MAX_FEED = 60;

const roundKey = (code: string) => `dronedraw:round:${code}`;
/** A saved turn older than this belongs to another session. */
const MAX_SAVED_AGE_MS = 30 * 60 * 1000;
/** A running turn whose timer ran out this long ago has surely moved on: wait for the host instead. */
const STALE_TURN_MS = 30 * 1000;

/**
 * Keeps this tab's turn in sessionStorage, so a reload mid-round comes back in the same phase with the same
 * chat, scores and (for the drawer) drawing. The host's catch-up then corrects whatever changed meanwhile.
 */
export function saveRound(code: string, round: PhoneRound | null) {
  try {
    if (round) sessionStorage.setItem(roundKey(code), JSON.stringify({ savedAt: Date.now(), round }));
    else sessionStorage.removeItem(roundKey(code));
  } catch {
    // Private mode or full storage: a reload then waits for the host, like before.
  }
}

export function loadRound(code: string, now: number = Date.now()): PhoneRound | null {
  try {
    const raw = sessionStorage.getItem(roundKey(code));
    if (!raw) return null;
    const saved = JSON.parse(raw) as { savedAt?: unknown; round?: PhoneRound };
    const round = saved.round;
    if (typeof saved.savedAt !== "number" || now - saved.savedAt > MAX_SAVED_AGE_MS) return null;
    if (!round || typeof round.round !== "number" || typeof round.drawerId !== "string" || !Array.isArray(round.feed)) {
      return null;
    }
    const endsAt = round.phase === "choosing" ? round.chooseEndsAt : round.phase === "drawing" ? round.drawEndsAt : null;
    if (endsAt !== null && now - endsAt > STALE_TURN_MS) return null;
    // Speech bubbles are a few seconds of fun, not state.
    return { ...round, bubbles: {} };
  } catch {
    return null;
  }
}

function secondsUntil(endsAt: number, now: number) {
  return Math.max(1, Math.round((endsAt - now) / 1000));
}

function addLine(round: PhoneRound, line: Omit<PhoneRound["feed"][number], "id">, now: number): PhoneRound["feed"] {
  return [...round.feed, { ...line, id: `${now}-${round.feed.length}-${Math.random().toString(36).slice(2, 6)}` }].slice(-MAX_FEED);
}

function withLine(round: PhoneRound, line: Omit<PhoneRound["feed"][number], "id">, now: number): PhoneRound {
  return { ...round, feed: addLine(round, line, now) };
}

/**
 * Who draws after this turn. Phones never get the host's drawer order, but the scores in `round_end` follow it
 * (the host builds them from the same player list when the game starts and only ever appends), so the next
 * entry after the drawer is the next drawer. Null when the game is over.
 */
export function nextDrawerId(round: PhoneRound): string | null {
  if (round.gameOver || !round.drawerId || round.scores.length < 2) return null;
  const index = round.scores.findIndex((s) => s.playerId === round.drawerId);
  if (index < 0) return null;
  return round.scores[(index + 1) % round.scores.length].playerId;
}

export function applyRoundMessage(round: PhoneRound | null, msg: GameMessage, now: number = Date.now()): PhoneRound | null {
  switch (msg.type) {
    case "start_round": {
      // After a game over, the next start_round is a new game (Play again): never the same turn, scores from 0.
      const newGame = round?.gameOver ?? false;
      const same = !newGame && round !== null && round.round === msg.round && round.drawerId === msg.drawerId;
      const scores = newGame ? [] : (round?.scores ?? []);
      if (same && round.phase === "choosing") return { ...round, wordOptions: msg.wordOptions ?? round.wordOptions, mode: msg.mode ?? round.mode };
      if (same) return round;
      const fresh: PhoneRound = {
        round: msg.round,
        totalRounds: msg.totalRounds,
        drawerId: msg.drawerId,
        phase: "choosing",
        chooseEndsAt: msg.chooseEndsAt,
        chooseSeconds: secondsUntil(msg.chooseEndsAt, now),
        wordOptions: msg.wordOptions ?? [],
        word: null,
        hint: null,
        drawEndsAt: null,
        drawSeconds: 0,
        endWord: null,
        strokes: [],
        droneCount: msg.droneCount,
        mode: msg.mode,
        area: msg.area,
        ceilingHeight: msg.ceilingHeight,
        drawingDone: false,
        scores,
        startScores: scores,
        endReason: null,
        gameOver: false,
        endedAt: null,
        guessedIds: [],
        gains: {},
        bubbles: {},
        feed: round?.feed ?? [],
      };
      return withLine(fresh, { playerId: msg.drawerId, text: "is drawing now", tone: "system" }, now);
    }
    case "word_chosen": {
      if (!round || msg.drawerId !== round.drawerId) return round;
      if ("word" in msg) return { ...round, word: msg.word };
      if (round.phase === "drawing") return round;
      return {
        ...round,
        phase: "drawing",
        wordOptions: [],
        hint: msg.hint,
        drawEndsAt: msg.drawEndsAt,
        drawSeconds: secondsUntil(msg.drawEndsAt, now),
      };
    }
    case "stroke": {
      if (!round || round.phase !== "drawing" || msg.drawerId !== round.drawerId || round.drawingDone) return round;
      const existing = round.strokes.some((s) => s.id === msg.strokeId);
      const strokes = existing
        ? round.strokes.map((s) => (s.id === msg.strokeId ? { ...s, points: [...s.points, ...msg.points] } : s))
        : [...round.strokes, { id: msg.strokeId, color: msg.color, points: msg.points }];
      return { ...round, strokes };
    }
    case "stroke_removed":
    case "canvas_cleared":
    case "drawing_done": {
      if (!round || round.phase !== "drawing" || msg.drawerId !== round.drawerId || round.drawingDone) return round;
      if (msg.type === "drawing_done") return { ...round, drawingDone: true };
      if (msg.type === "canvas_cleared") return { ...round, strokes: [] };
      return { ...round, strokes: round.strokes.filter((s) => s.id !== msg.strokeId) };
    }
    case "guess": {
      // Guesses only come from the host (with a verdict); a raw guess from a phone is ignored.
      if (!round || !msg.verdict) return round;
      if (msg.verdict === "close") return withLine(round, { text: `'${msg.text}' is close!`, tone: "close" }, now);
      // A guess from someone who already guessed only reaches the others who know the word.
      const insider = round.guessedIds.includes(msg.playerId);
      const next = withLine(round, { playerId: msg.playerId, text: msg.text, tone: insider ? "insider" : "default" }, now);
      return { ...next, bubbles: { ...round.bubbles, [msg.playerId]: { id: `${now}-${msg.text}`, text: msg.text } } };
    }
    case "correct_guess": {
      if (!round) return round;
      // Sent again when the phone reconnects (catch-up): only the scores can be news.
      if (round.guessedIds.includes(msg.playerId)) return { ...round, scores: msg.scores };
      const next = withLine(round, { playerId: msg.playerId, text: "guessed the word!", tone: "correct" }, now);
      return {
        ...next,
        scores: msg.scores,
        guessedIds: [...new Set([...round.guessedIds, msg.playerId])],
        gains: { ...round.gains, [msg.playerId]: msg.points },
        bubbles: { ...round.bubbles, [msg.playerId]: { id: `${now}-correct`, text: "Guessed it!" } },
      };
    }
    case "player_join":
      return round ? withLine(round, { text: `${msg.player.name} joined`, tone: "system" }, now) : round;
    case "round_end": {
      if (!round) return round;
      // Catch-up after a reconnect: the same end again must not restart the end screen or repeat the word.
      if (round.phase === "round_end" && round.round === msg.round) {
        // Except an emergency stop between two turns: it ends the game, so its card shows a few seconds first.
        const stoppedNow = msg.gameOver && !round.gameOver;
        return {
          ...round,
          scores: msg.scores,
          gameOver: msg.gameOver,
          endWord: msg.word || round.endWord,
          ...(stoppedNow ? { endReason: msg.reason, endedAt: now } : {}),
        };
      }
      const ended: PhoneRound = {
        ...round,
        phase: "round_end",
        wordOptions: [],
        endWord: msg.word,
        scores: msg.scores,
        endReason: msg.reason,
        gameOver: msg.gameOver,
        endedAt: now,
      };
      return msg.word ? withLine(ended, { text: `The word was ${msg.word}`, tone: "system" }, now) : ended;
    }
    default:
      return round;
  }
}
