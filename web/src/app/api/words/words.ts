import { z } from "zod";
import { WORD_OPTIONS } from "@/lib/game";

/*
 * Shared by the /api/words route and the admin words page: how a word is
 * cleaned up and checked before it goes into the `words` table.
 */

export const MAX_WORD_LENGTH = 30;
export const MAX_WORDS_PER_REQUEST = 500;
/** The drawer gets 3 options; with fewer words the game uses its built-in list. */
export const MIN_GAME_WORDS = WORD_OPTIONS;

/** Lower case, trimmed, single spaces: the same form the database check expects. */
export function normalizeWord(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Letters (accents too), digits, spaces, hyphens and apostrophes, with at least one letter. */
const WORD_PATTERN = /^(?=.*\p{L})[\p{L}\p{N} '-]+$/u;

export function isValidWord(word: string): boolean {
  return word.length <= MAX_WORD_LENGTH && WORD_PATTERN.test(word);
}

/** Split pasted text on new lines and commas, clean up every word, drop empty ones. */
export function splitWords(text: string): string[] {
  return text
    .split(/[\n,;]/)
    .map(normalizeWord)
    .filter((w) => w !== "");
}

export const wordRowSchema = z.object({ id: z.number().int(), word: z.string(), created_at: z.string() });
export type WordRow = z.infer<typeof wordRowSchema>;

export const INVALID_WORD_MESSAGE = `Words can have letters, digits, spaces, hyphens and apostrophes, at most ${MAX_WORD_LENGTH} characters`;
