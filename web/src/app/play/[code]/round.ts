import type { ChatLine } from "@/components/game/Chat";
import type { GameMessage, Score, Stroke } from "@/lib/types";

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
  drawingDone: boolean;
  scores: Score[];
  guessedIds: string[];
  /** Chat lines with player ids; the screen fills in the names. */
  feed: (Omit<ChatLine, "name"> & { playerId?: string })[];
};

const MAX_FEED = 60;

function secondsUntil(endsAt: number, now: number) {
  return Math.max(1, Math.round((endsAt - now) / 1000));
}

function addLine(round: PhoneRound, line: PhoneRound["feed"][number]): PhoneRound["feed"] {
  return [...round.feed, line].slice(-MAX_FEED);
}

export function applyRoundMessage(round: PhoneRound | null, msg: GameMessage, now: number = Date.now()): PhoneRound | null {
  switch (msg.type) {
    case "start_round": {
      const same = round !== null && round.round === msg.round && round.drawerId === msg.drawerId;
      if (same && round.phase === "choosing") return { ...round, wordOptions: msg.wordOptions ?? round.wordOptions };
      if (same) return round;
      return {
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
        drawingDone: false,
        scores: round?.scores ?? [],
        guessedIds: [],
        feed: round?.feed ?? [],
      };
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
      if (!round || !msg.verdict) return round;
      return {
        ...round,
        feed: addLine(round, {
          id: `${now}-${round.feed.length}`,
          playerId: msg.playerId,
          text: msg.text,
          tone: msg.verdict === "close" ? "close" : "default",
        }),
      };
    }
    case "correct_guess": {
      if (!round) return round;
      return {
        ...round,
        scores: msg.scores,
        guessedIds: [...new Set([...round.guessedIds, msg.playerId])],
        feed: addLine(round, { id: `${now}-${round.feed.length}`, playerId: msg.playerId, text: "guessed the word!", tone: "correct" }),
      };
    }
    case "round_end":
      return round ? { ...round, phase: "round_end", wordOptions: [], endWord: msg.word, scores: msg.scores } : round;
    default:
      return round;
  }
}
