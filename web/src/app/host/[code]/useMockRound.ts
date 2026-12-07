"use client";

import { useEffect } from "react";
import { handleMessage, type Step } from "@/lib/game";
import { mockStrokes, mockWords } from "@/lib/mocks";
import type { GameMessage, GameState } from "@/lib/types";

type Dispatch = (run: (state: GameState) => Step) => void;

const PICK_MS = 2500;
const STROKE_MS = 1500;
const WRONG_GUESS_MS = 2500;
/** Correct guesses wait a bit, so the room sees the drones fly the drawing first. */
const FIRST_CORRECT_MS = 16000;
const CORRECT_GAP_MS = 2500;

const turnOf = (state: GameState) => `${state.round}:${state.drawerId}`;

/**
 * Demo mode (no Supabase): the mock players play the turn, so a round runs from start to end on one screen.
 * The drawer picks a word and draws `mockStrokes`, the others guess wrong a few times and then get it.
 * Everything goes through `handleMessage`, the same path as messages from real phones.
 */
export function useMockRound(enabled: boolean, game: GameState, dispatch: Dispatch) {
  const turn = turnOf(game);
  const { phase } = game;

  useEffect(() => {
    if (!enabled || (phase !== "choosing_word" && phase !== "drawing")) return;
    const timers: ReturnType<typeof setTimeout>[] = [];

    // Only acts if the turn is still the same; the drawer and the guessers come from the latest state.
    function at(ms: number, message: (state: GameState) => GameMessage | null) {
      timers.push(
        setTimeout(() => {
          dispatch((state) => {
            const msg = turnOf(state) === turn ? message(state) : null;
            return msg ? handleMessage(state, msg) : { state, outgoing: [] };
          });
        }, ms),
      );
    }

    if (phase === "choosing_word") {
      at(PICK_MS, (s) =>
        s.drawerId && s.wordOptions[0] ? { type: "word_chosen", drawerId: s.drawerId, word: s.wordOptions[0] } : null,
      );
    }

    if (phase === "drawing") {
      mockStrokes.forEach((stroke, i) => {
        at(STROKE_MS * (i + 1), (s) =>
          s.drawerId
            ? { type: "stroke", drawerId: s.drawerId, strokeId: `${turn}-${stroke.id}`, color: stroke.color, points: stroke.points, done: true }
            : null,
        );
      });
      at(STROKE_MS * (mockStrokes.length + 1), (s) => (s.drawerId ? { type: "drawing_done", drawerId: s.drawerId } : null));

      const guessers = game.players.filter((p) => p.id !== game.drawerId);
      guessers.forEach((player, i) => {
        at(STROKE_MS * 2 + WRONG_GUESS_MS * i, (s) => {
          const wrong = mockWords.filter((w) => w !== s.word);
          return { type: "guess", playerId: player.id, text: wrong[(i * 5 + s.round) % wrong.length] };
        });
        at(FIRST_CORRECT_MS + CORRECT_GAP_MS * i, (s) => (s.word ? { type: "guess", playerId: player.id, text: s.word } : null));
      });
    }

    return () => timers.forEach(clearTimeout);
    // game.players and game.drawerId are part of `turn`; the schedule only restarts for a new turn or phase.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, turn, phase, dispatch]);
}
