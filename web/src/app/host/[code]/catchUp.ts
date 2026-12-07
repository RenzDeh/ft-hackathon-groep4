import { sortedScores, wordHint } from "@/lib/game";
import type { GameMessage, GameState } from "@/lib/types";
import type { PhoneRound } from "../../play/[code]/round";

/**
 * What a phone that (re)connects mid-game needs to land in the current phase, in the order the game sent it.
 * Phones ignore what they already know, so sending it on every reconnect is safe. The word only goes to the drawer.
 */
export function catchUpMessages(game: GameState, view: PhoneRound | null, playerId: string): GameMessage[] {
  if (game.phase === "lobby" || !game.drawerId) return [];
  const drawerId = game.drawerId;
  const drawer = playerId === drawerId;
  const scores = sortedScores(game.scores);
  const messages: GameMessage[] = [
    {
      type: "start_round",
      round: game.round,
      totalRounds: game.settings.rounds,
      drawerId,
      chooseEndsAt: game.chooseEndsAt ?? Date.now(),
      droneCount: game.settings.droneCount,
      mode: game.settings.mode,
      area: game.settings.area,
      ceilingHeight: game.settings.ceilingHeight,
      ...(drawer && game.phase === "choosing_word" ? { wordOptions: game.wordOptions } : {}),
    },
  ];
  if (game.phase === "drawing" && game.word && game.drawEndsAt !== null) {
    messages.push({ type: "word_chosen", drawerId, hint: wordHint(game.word), drawEndsAt: game.drawEndsAt });
    if (drawer) messages.push({ type: "word_chosen", drawerId, word: game.word });
    if (game.drawingDone) messages.push({ type: "drawing_done", drawerId });
  }
  for (const id of game.correctGuessers) {
    messages.push({ type: "correct_guess", playerId: id, points: view?.gains[id] ?? 0, scores });
  }
  if (game.phase === "round_end" || game.phase === "game_over") {
    messages.push({
      type: "round_end",
      round: game.round,
      word: game.word ?? "",
      reason: view?.endReason ?? "time_up",
      scores,
      gameOver: game.phase === "game_over",
    });
  }
  return messages;
}
