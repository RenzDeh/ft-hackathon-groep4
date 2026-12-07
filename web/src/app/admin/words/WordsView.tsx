"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { z } from "zod";
import { AdminButton } from "@/components/admin/AdminButton";
import { Field, TextArea, TextInput } from "@/components/admin/AdminField";
import { IconPlus, IconTrash } from "@/components/admin/AdminIcons";
import { AdminPage, Card } from "@/components/admin/AdminPage";
import { AdminStatusBadge } from "@/components/admin/AdminStatusBadge";
import { AdminTable, Td, Th, Tr } from "@/components/admin/AdminTable";
import { EmptyState, ErrorState, LoadingState, Notice } from "@/components/admin/AdminStates";
import { SUPABASE_CONFIGURED } from "@/components/admin/useDroneLogs";
import { mockWords } from "@/lib/mocks";
import {
  INVALID_WORD_MESSAGE,
  isValidWord,
  MAX_WORDS_PER_REQUEST,
  MIN_GAME_WORDS,
  splitWords,
  wordRowSchema,
  type WordRow,
} from "@/app/api/words/words";
import { dateFormat } from "../swarms/SwarmList";

/*
 * The words the drawer can get. The game reads this list at the start of every
 * game (loadWordPool in lib/game.ts): changes here count from the next game on.
 * With fewer than 3 words, or without Supabase, the game uses its built-in list.
 */

const listSchema = z.union([
  z.object({ ok: z.literal(true), words: z.array(wordRowSchema) }),
  z.object({ ok: z.literal(false), message: z.string() }),
]);

const addSchema = z.union([
  z.object({ ok: z.literal(true), added: z.array(wordRowSchema), skipped: z.number() }),
  z.object({ ok: z.literal(false), message: z.string(), invalid: z.array(z.string()).optional() }),
]);

const deleteSchema = z.union([
  z.object({ ok: z.literal(true), deleted: z.number() }),
  z.object({ ok: z.literal(false), message: z.string() }),
]);

const MOCK_ROWS: WordRow[] = mockWords.map((word, i) => ({ id: i + 1, word, created_at: "2026-12-07T09:00:00.000Z" }));

type ListState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; words: WordRow[]; source: "database" | "mock" };

type Feedback = { tone: "success" | "neutral" | "danger"; text: string } | null;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function sortRows(rows: WordRow[]): WordRow[] {
  return [...rows].sort((a, b) => a.word.localeCompare(b.word));
}

export function WordsView() {
  const [list, setList] = useState<ListState>(
    SUPABASE_CONFIGURED ? { status: "loading" } : { status: "ready", words: MOCK_ROWS, source: "mock" },
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!SUPABASE_CONFIGURED) return;
    let active = true;
    fetch("/api/words", { cache: "no-store" })
      .then(async (response) => {
        const body = listSchema.safeParse(await response.json().catch(() => null));
        if (!active) return;
        if (!body.success) setList({ status: "error", message: `Unexpected answer from the server (HTTP ${response.status})` });
        else if (!body.data.ok) setList({ status: "error", message: body.data.message });
        else setList({ status: "ready", words: body.data.words, source: "database" });
      })
      .catch(() => {
        if (active) setList({ status: "error", message: "Could not reach the server" });
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const reload = useCallback(() => {
    setList({ status: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  const ready = list.status === "ready";
  const words = useMemo(() => (list.status === "ready" ? list.words : []), [list]);
  const mock = ready && list.source === "mock";
  const enough = words.length >= MIN_GAME_WORDS;

  function addRows(rows: WordRow[]) {
    setList((current) =>
      current.status === "ready" ? { ...current, words: sortRows([...current.words, ...rows]) } : current,
    );
  }

  function removeRow(id: number) {
    setList((current) =>
      current.status === "ready" ? { ...current, words: current.words.filter((w) => w.id !== id) } : current,
    );
  }

  return (
    <AdminPage
      title="Words"
      meta={
        ready && (
          <>
            <span className="font-mono text-ui-sm text-ink-muted tabular-nums">{words.length}</span>
            {mock ? (
              <AdminStatusBadge tone="warning">Mock data</AdminStatusBadge>
            ) : enough ? (
              <AdminStatusBadge tone="success">Used by the game</AdminStatusBadge>
            ) : (
              <AdminStatusBadge tone="warning">Built-in list in use</AdminStatusBadge>
            )}
          </>
        )
      }
    >
      {mock && (
        <Notice tone="warning" title="Supabase is not configured">
          These are the built-in words the game uses without a database. Set the Supabase variables in web/.env.local
          to manage your own list.
        </Notice>
      )}
      {ready && !mock && !enough && (
        <Notice tone="warning" title={`The game needs at least ${MIN_GAME_WORDS} words`}>
          With {plural(words.length, "word")} in the list, the game uses its built-in list of {mockWords.length} words.
          Add words below to use your own.
        </Notice>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <AddWordsCard
          disabled={!ready || mock}
          existing={words}
          onAdded={addRows}
          showStarter={ready && !mock && words.length === 0}
        />
        <WordListCard list={list} words={words} mock={mock} onRetry={reload} onDeleted={removeRow} />
      </div>
    </AdminPage>
  );
}

function AddWordsCard({
  disabled,
  existing,
  onAdded,
  showStarter,
}: {
  disabled: boolean;
  existing: WordRow[];
  onAdded: (rows: WordRow[]) => void;
  showStarter: boolean;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const parsed = useMemo(() => [...new Set(splitWords(text))], [text]);
  const known = useMemo(() => new Set(existing.map((w) => w.word)), [existing]);
  const invalid = parsed.filter((w) => !isValidWord(w));
  const fresh = parsed.filter((w) => isValidWord(w) && !known.has(w));

  async function submit(list: string[]) {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const response = await fetch("/api/words", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ words: list }),
      });
      const body = addSchema.safeParse(await response.json().catch(() => null));
      if (!body.success) {
        setError(`Unexpected answer from the server (HTTP ${response.status})`);
      } else if (!body.data.ok) {
        const bad = body.data.invalid?.length ? `: ${body.data.invalid.join(", ")}` : "";
        setError(`${body.data.message}${bad}`);
      } else {
        onAdded(body.data.added);
        setText("");
        const skipped = body.data.skipped > 0 ? `, ${plural(body.data.skipped, "word")} already in the list` : "";
        setFeedback({
          tone: body.data.added.length > 0 ? "success" : "neutral",
          text: `Added ${plural(body.data.added.length, "word")}${skipped}.`,
        });
      }
    } catch {
      setError("Could not reach the server");
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy || disabled) return;
    if (parsed.length === 0) return setError("Type at least one word");
    if (invalid.length > 0) return setError(`${INVALID_WORD_MESSAGE}: ${invalid.join(", ")}`);
    if (parsed.length > MAX_WORDS_PER_REQUEST) return setError(`Add at most ${MAX_WORDS_PER_REQUEST} words at once`);
    void submit(parsed);
  }

  let hint = "One word per line, or separate them with commas. Upper case is turned into lower case.";
  if (parsed.length > 0) {
    const already = parsed.length - fresh.length - invalid.length;
    hint = `${plural(fresh.length, "new word")}${already > 0 ? `, ${already} already in the list` : ""}${
      invalid.length > 0 ? `, ${invalid.length} not allowed` : ""
    }.`;
  }

  return (
    <Card title="Add words" description="New words count from the next game on.">
      <form onSubmit={onSubmit} className="flex flex-col gap-4 p-5">
        <Field label="Words" hint={hint} error={error}>
          {(props) => (
            <TextArea
              {...props}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError(null);
              }}
              placeholder={"house\nrocket\nice cream"}
              disabled={disabled || busy}
              spellCheck={false}
              autoCapitalize="none"
              className="font-sans text-ui"
            />
          )}
        </Field>
        <div className="flex flex-wrap items-center gap-2">
          <AdminButton type="submit" variant="primary" disabled={disabled || busy || fresh.length === 0}>
            <IconPlus className="size-4" />
            {busy ? "Adding…" : fresh.length > 0 ? `Add ${plural(fresh.length, "word")}` : "Add words"}
          </AdminButton>
          {showStarter && (
            <AdminButton disabled={busy} onClick={() => void submit([...mockWords])}>
              Add the {mockWords.length} starter words
            </AdminButton>
          )}
        </div>
        {feedback && (
          <p role="status" className={feedback.tone === "success" ? "text-ui-sm text-success" : "text-ui-sm text-ink-muted"}>
            {feedback.text}
          </p>
        )}
      </form>
    </Card>
  );
}

function WordListCard({
  list,
  words,
  mock,
  onRetry,
  onDeleted,
}: {
  list: ListState;
  words: WordRow[];
  mock: boolean;
  onRetry: () => void;
  onDeleted: (id: number) => void;
}) {
  const [query, setQuery] = useState("");
  const [deleting, setDeleting] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const filter = query.trim().toLowerCase();
  const shown = filter ? words.filter((w) => w.word.includes(filter)) : words;

  async function remove(row: WordRow) {
    setDeleting(row.id);
    setFeedback(null);
    try {
      const response = await fetch("/api/words", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [row.id] }),
      });
      const body = deleteSchema.safeParse(await response.json().catch(() => null));
      if (!body.success) setFeedback({ tone: "danger", text: `Unexpected answer from the server (HTTP ${response.status})` });
      else if (!body.data.ok) setFeedback({ tone: "danger", text: body.data.message });
      else {
        onDeleted(row.id);
        setFeedback({ tone: "neutral", text: `Deleted “${row.word}”.` });
      }
    } catch {
      setFeedback({ tone: "danger", text: "Could not reach the server" });
    } finally {
      setDeleting(null);
    }
  }

  return (
    <Card
      title="Word list"
      description="The drawer gets 3 of these, never one that was already drawn in the same game."
      actions={
        list.status === "ready" &&
        words.length > 0 && (
          <Field label="Search words" className="w-48 [&>label]:sr-only">
            {(props) => (
              <TextInput {...props} type="search" placeholder="Search…" value={query} onChange={(e) => setQuery(e.target.value)} />
            )}
          </Field>
        )
      }
    >
      {list.status === "loading" && <LoadingState label="Loading words…" rows={6} />}
      {list.status === "error" && (
        <ErrorState className="m-4" title="Could not load the words" message={list.message} onRetry={onRetry} />
      )}
      {list.status === "ready" && words.length === 0 && (
        <EmptyState title="No words yet">Add words on the left, or start with the starter words.</EmptyState>
      )}
      {list.status === "ready" && words.length > 0 && shown.length === 0 && (
        <EmptyState title="No matching words">No word contains “{query.trim()}”.</EmptyState>
      )}
      {feedback && (
        <p
          role={feedback.tone === "danger" ? "alert" : "status"}
          className={feedback.tone === "danger" ? "px-5 pt-3 text-ui-sm text-danger" : "px-5 pt-3 text-ui-sm text-ink-muted"}
        >
          {feedback.text}
        </p>
      )}
      {shown.length > 0 && (
        <AdminTable caption="Words the game can use">
          <thead>
            <tr>
              <Th>Word</Th>
              <Th className="text-right">Added</Th>
              <Th className="w-0">
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <Tr key={row.id}>
                <Td className="font-medium text-ink">{row.word}</Td>
                <Td className="text-right font-mono text-ui-sm whitespace-nowrap text-ink-muted tabular-nums">
                  {mock ? "Built in" : <time dateTime={row.created_at}>{dateFormat.format(new Date(row.created_at))}</time>}
                </Td>
                <Td className="text-right">
                  {!mock && (
                    <AdminButton
                      size="sm"
                      variant="ghost"
                      disabled={deleting !== null}
                      onClick={() => void remove(row)}
                      aria-label={`Delete ${row.word}`}
                    >
                      <IconTrash className="size-4" />
                      {deleting === row.id ? "Deleting…" : "Delete"}
                    </AdminButton>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </AdminTable>
      )}
    </Card>
  );
}
