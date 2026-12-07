import type { GameMessage } from "@/lib/types";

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
};

function secondsUntil(endsAt: number, now: number) {
  return Math.max(1, Math.round((endsAt - now) / 1000));
}

export function applyRoundMessage(round: PhoneRound | null, msg: GameMessage, now: number = Date.now()): PhoneRound | null {
  switch (msg.type) {
    case "start_round": {
      const same = round !== null && round.round === msg.round && round.drawerId === msg.drawerId;
      if (same) return { ...round, wordOptions: msg.wordOptions ?? round.wordOptions };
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
    case "round_end":
      return round ? { ...round, phase: "round_end", wordOptions: [], endWord: msg.word } : round;
    default:
      return round;
  }
}
