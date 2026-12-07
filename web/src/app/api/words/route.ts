import { connection } from "next/server";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { missingServiceKey, supabaseService } from "@/lib/supabaseServer";
import { isAdmin, unauthorized } from "../admin/auth";
import { INVALID_WORD_MESSAGE, isValidWord, MAX_WORDS_PER_REQUEST, normalizeWord, wordRowSchema } from "./words";

/*
 * The word list the drawer gets 3 options from (table `words`). The game reads
 * the table itself at the start of every game (loadWordPool in lib/game.ts);
 * this route is for the admin: list (open), add and delete (admin PIN session).
 */

const addSchema = z.object({
  words: z
    .array(z.string())
    .min(1, "Add at least one word")
    .max(MAX_WORDS_PER_REQUEST, `Add at most ${MAX_WORDS_PER_REQUEST} words at once`),
});

const deleteSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1, "Choose at least one word").max(MAX_WORDS_PER_REQUEST),
});

function fail(status: number, message: string, invalid: string[] = []) {
  return Response.json({ ok: false, message, invalid }, { status });
}

export async function GET() {
  await connection();
  const { data, error } = await supabase().from("words").select("id, word, created_at").order("word");
  if (error) return fail(502, "Loading the words from the database failed");
  const words = z.array(wordRowSchema).safeParse(data);
  if (!words.success) return fail(502, "The database returned unexpected data");
  return Response.json({ ok: true, words: words.data });
}

export async function POST(request: Request) {
  if (!(await isAdmin())) return unauthorized();
  const input = addSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return fail(400, input.error.issues[0]?.message ?? "Invalid request");

  const normalized = input.data.words.map(normalizeWord).filter((w) => w !== "");
  const invalid = normalized.filter((w) => !isValidWord(w));
  if (invalid.length > 0) return fail(422, INVALID_WORD_MESSAGE, invalid);
  const unique = [...new Set(normalized)];
  if (unique.length === 0) return fail(400, "Add at least one word");

  // Writes need the service_role key: the anon key may only read.
  const db = supabaseService();
  if (!db) return missingServiceKey();
  // Words that already exist are skipped, not an error.
  const { data, error } = await db
    .from("words")
    .upsert(
      unique.map((word) => ({ word })),
      { onConflict: "word", ignoreDuplicates: true },
    )
    .select("id, word, created_at");
  if (error) return fail(502, "Saving to the database failed");
  const added = z.array(wordRowSchema).safeParse(data);
  if (!added.success) return fail(502, "The database returned unexpected data");

  return Response.json(
    { ok: true, added: added.data, skipped: unique.length - added.data.length },
    { status: added.data.length > 0 ? 201 : 200 },
  );
}

export async function DELETE(request: Request) {
  if (!(await isAdmin())) return unauthorized();
  const input = deleteSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return fail(400, input.error.issues[0]?.message ?? "Invalid request");

  const db = supabaseService();
  if (!db) return missingServiceKey();
  const { data, error } = await db.from("words").delete().in("id", input.data.ids).select("id");
  if (error) return fail(502, "Deleting from the database failed");
  return Response.json({ ok: true, deleted: data.length });
}
