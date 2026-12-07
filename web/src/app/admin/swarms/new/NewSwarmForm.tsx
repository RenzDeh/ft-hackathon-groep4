"use client";

import { useRouter } from "next/navigation";
import { Fragment, useId, useMemo, useRef, useState, type DragEvent, type FormEvent } from "react";
import { z } from "zod";
import { AdminButton } from "@/components/admin/AdminButton";
import { Field, TextArea, TextInput } from "@/components/admin/AdminField";
import { AdminPage, Card, StatusText } from "@/components/admin/AdminPage";
import { AdminTable, Td, Th, Tr } from "@/components/admin/AdminTable";
import { EmptyState, Notice } from "@/components/admin/AdminStates";
import { useAdminSession } from "@/components/admin/AdminSession";
import { SUPABASE_CONFIGURED } from "@/components/admin/useDroneLogs";
import { useSwarms } from "@/components/admin/useSwarms";
import { cn } from "@/components/ui/cn";
// Read-only: the same parser the server uses (Abdullah's route), so the preview matches the upload.
import { DEFAULT_BRIDGE_ID, MAX_DRONES_PER_SWARM, parseSwarmCsv, type CsvError } from "@/app/api/swarms/csv";

const EXAMPLE = `naam,type,adres
Drone 1,real,radio://0/80/2M/E7E7E7E7E1
Drone 2,virtual,
Drone 3,virtual,`;

const CRUMBS = [{ label: "Swarms", href: "/admin/swarms" }];

const answerSchema = z.object({
  ok: z.boolean(),
  message: z.string().optional(),
  errors: z.array(z.object({ line: z.number(), message: z.string() })).optional(),
  swarm: z.object({ id: z.string() }).optional(),
});

type Row = { line: number; cells: string[] };

/** The lines of the CSV with their line numbers, for the preview (the parser checks them). */
function previewRows(text: string): { header: Row | null; rows: Row[] } {
  const lines = text
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .map((content, i) => ({ line: i + 1, content }))
    .filter((l) => l.content.trim() !== "");
  const split = (line: string) => line.split(/[,;](?=(?:[^"]*"[^"]*")*[^"]*$)/).map((c) => c.trim().replace(/^"|"$/g, ""));
  const [first, ...rest] = lines;
  return {
    header: first ? { line: first.line, cells: split(first.content) } : null,
    rows: rest.map((l) => ({ line: l.line, cells: split(l.content) })),
  };
}

type Banner = { tone: "danger" | "warning"; title: string; message?: string } | null;

export function NewSwarmForm() {
  const router = useRouter();
  const { expire } = useAdminSession();
  const swarms = useSwarms();
  const [name, setName] = useState("");
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [mode, setMode] = useState<"file" | "paste">("file");
  const [bridgeId, setBridgeId] = useState(DEFAULT_BRIDGE_ID);
  const [serverErrors, setServerErrors] = useState<CsvError[]>([]);
  const [nameError, setNameError] = useState<string | null>(null);
  const [banner, setBanner] = useState<Banner>(null);
  const [pending, setPending] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const tabsId = useId();

  const parsed = useMemo(() => (csv.trim() ? parseSwarmCsv(csv) : null), [csv]);
  const preview = useMemo(() => previewRows(csv), [csv]);
  const errors = useMemo(() => {
    const all = [...(parsed && !parsed.ok ? parsed.errors : []), ...serverErrors];
    const byLine = new Map<number, string[]>();
    for (const e of all) byLine.set(e.line, [...(byLine.get(e.line) ?? []), e.message]);
    return byLine;
  }, [parsed, serverErrors]);
  const errorCount = [...errors.values()].reduce((n, list) => n + list.length, 0);
  const headerErrors = preview.header ? errors.get(preview.header.line) : undefined;

  const typeOf = (row: Row) => (row.cells[1] ?? "").toLowerCase();
  const realCount = preview.rows.filter((r) => typeOf(r) === "real").length;
  const virtualCount = preview.rows.filter((r) => typeOf(r) === "virtual").length;
  const clientValid = parsed?.ok === true;

  function loadText(text: string, file: string | null) {
    setCsv(text);
    setFileName(file);
    setServerErrors([]);
    setBanner(null);
  }

  function readFile(file: File | undefined) {
    if (!file) return;
    if (!/\.(csv|txt)$/i.test(file.name) && file.type !== "text/csv") {
      setBanner({ tone: "danger", title: "This is not a CSV file", message: `${file.name}: choose a .csv file.` });
      return;
    }
    file
      .text()
      .then((text) => loadText(text, file.name))
      .catch(() => setBanner({ tone: "danger", title: "Could not read the file", message: file.name }));
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    readFile(event.dataTransfer.files[0]);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBanner(null);
    setServerErrors([]);
    if (!name.trim()) {
      setNameError("Give the swarm a name.");
      return;
    }
    setNameError(null);
    if (!clientValid) {
      setBanner({ tone: "danger", title: "Fix the CSV first", message: "The rows with errors are marked in the preview." });
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/swarms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), csv, bridgeId: realCount > 0 ? bridgeId.trim() || undefined : undefined }),
      });
      const body = answerSchema.safeParse(await response.json().catch(() => null));
      const answer = body.success ? body.data : null;
      if (response.status === 201 && answer?.swarm) {
        swarms.reload();
        router.push(`/admin/swarms/${answer.swarm.id}`);
        return;
      }
      const message = answer?.message;
      if (answer?.errors?.length) setServerErrors(answer.errors);
      if (response.status === 401) {
        expire();
        return;
      }
      if (response.status === 409) {
        if (message?.toLowerCase().includes("name")) setNameError(message);
        setBanner({ tone: "warning", title: "Already in use", message: message ?? "The name or an address is already taken." });
      } else if (response.status === 422) {
        setBanner({ tone: "danger", title: "The CSV has errors", message: "The server rejected these rows. See the preview." });
      } else if (response.status === 400) {
        setBanner({ tone: "danger", title: "Invalid request", message: message ?? "Check the name and the CSV." });
      } else {
        setBanner({ tone: "danger", title: "Upload failed", message: message ?? `HTTP ${response.status}` });
      }
    } catch {
      setBanner({ tone: "danger", title: "Could not reach the server", message: "Check your connection and try again." });
    } finally {
      setPending(false);
    }
  }

  function downloadExample() {
    const url = URL.createObjectURL(new Blob([EXAMPLE + "\n"], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "swarm-example.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const tab = (value: "file" | "paste", label: string) => (
    <button
      type="button"
      role="tab"
      id={`${tabsId}-${value}`}
      aria-selected={mode === value}
      aria-controls={`${tabsId}-${value}-panel`}
      onClick={() => setMode(value)}
      className={cn(
        "-mb-px h-9 border-b-2 px-1 text-ui transition-colors duration-150 ease-standard motion-reduce:transition-none",
        mode === value ? "border-ink text-ink" : "border-transparent text-ink-muted hover:text-ink",
      )}
    >
      {label}
    </button>
  );

  return (
    <AdminPage title="New swarm" crumbs={CRUMBS}>
      {!SUPABASE_CONFIGURED && (
        <Notice tone="warning" title="Supabase is not configured">
          Uploading needs the database. You can still check a CSV in the preview.
        </Notice>
      )}

      <form onSubmit={submit} noValidate className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {banner && (
            <Notice tone={banner.tone} title={banner.title}>
              {banner.message}
            </Notice>
          )}

          <Card title="Details" bodyClassName="grid gap-4 p-4 sm:grid-cols-2">
            <Field label="Name" error={nameError} hint="Unique, up to 50 characters.">
              {(field) => (
                <TextInput
                  {...field}
                  value={name}
                  maxLength={50}
                  autoComplete="off"
                  onChange={(e) => {
                    setName(e.target.value);
                    setNameError(null);
                  }}
                  placeholder="Classroom swarm"
                />
              )}
            </Field>
            {realCount > 0 && (
              <Field label="Bridge id" hint={`The BRIDGE_ID in bridge/.env. Default ${DEFAULT_BRIDGE_ID}.`}>
                {(field) => (
                  <TextInput
                    {...field}
                    value={bridgeId}
                    maxLength={50}
                    autoComplete="off"
                    onChange={(e) => setBridgeId(e.target.value)}
                    className="font-mono"
                  />
                )}
              </Field>
            )}
          </Card>

          <Card
            title="Drones"
            description="CSV, one drone per line"
            bodyClassName="flex flex-col"
          >
            <div role="tablist" aria-label="CSV input" className="flex gap-5 border-b border-line px-4">
              {tab("file", "Upload file")}
              {tab("paste", "Paste")}
            </div>

            <div id={`${tabsId}-${mode}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${mode}`} className="p-4">
              {mode === "file" ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={onDrop}
                  className={cn(
                    "flex flex-col items-center justify-center gap-3 rounded-md border border-dashed px-4 py-8 text-center transition-colors duration-150 ease-standard motion-reduce:transition-none",
                    dragging ? "border-link bg-link/5" : "border-line-strong bg-surface-sunken",
                  )}
                >
                  <p className="text-ui text-ink">
                    {fileName ? (
                      <>
                        <span className="font-mono">{fileName}</span> loaded
                      </>
                    ) : (
                      "Drop a CSV file here"
                    )}
                  </p>
                  <p className="text-ui-sm text-ink-muted">or</p>
                  <AdminButton size="sm" onClick={() => fileInput.current?.click()}>
                    {fileName ? "Choose another file" : "Choose file"}
                  </AdminButton>
                  <input
                    ref={fileInput}
                    type="file"
                    accept=".csv,text/csv"
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden
                    onChange={(e) => {
                      readFile(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </div>
              ) : (
                <Field label="CSV" hint="Comma or semicolon separated. The first line is the header.">
                  {(field) => (
                    <TextArea
                      {...field}
                      value={csv}
                      spellCheck={false}
                      placeholder={EXAMPLE}
                      onChange={(e) => loadText(e.target.value, null)}
                    />
                  )}
                </Field>
              )}
            </div>

            <div className="border-t border-line">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                <h3 className="text-ui font-medium">Preview</h3>
                {preview.rows.length > 0 && (
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ui-sm text-ink-muted tabular-nums" aria-live="polite">
                    <span>{preview.rows.length} drones</span>
                    <span>{realCount} real</span>
                    <span>{virtualCount} virtual</span>
                    {errorCount > 0 ? (
                      <StatusText tone="danger">{errorCount === 1 ? "1 error" : `${errorCount} errors`}</StatusText>
                    ) : (
                      clientValid && <StatusText tone="success">Ready to upload</StatusText>
                    )}
                  </p>
                )}
              </div>

              {headerErrors && (
                <Notice tone="danger" className="mx-4 mb-3" title={`Line ${preview.header?.line}: header`}>
                  {headerErrors.join(" · ")}
                </Notice>
              )}

              {preview.rows.length === 0 ? (
                <EmptyState title="Nothing to preview yet" className="border-t border-line-subtle">
                  Upload or paste a CSV to see the drones here before you save them.
                </EmptyState>
              ) : (
                <AdminTable caption="Preview of the drones in the CSV" className="max-h-112 overflow-y-auto border-t border-line">
                  <thead className="sticky top-0 bg-surface-raised">
                    <tr>
                      <Th className="w-14 text-right">Line</Th>
                      <Th>Name</Th>
                      <Th>Type</Th>
                      <Th>Address</Th>
                      <Th className="hidden md:table-cell">Result</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((row) => {
                      const rowErrors = errors.get(row.line);
                      const [rowName, type = "", address = ""] = row.cells;
                      const result = rowErrors ? (
                        <span className="flex flex-col gap-0.5 text-ui-sm text-danger">
                          {rowErrors.map((message) => (
                            <span key={message}>{message}</span>
                          ))}
                        </span>
                      ) : (
                        <StatusText tone="success">OK</StatusText>
                      );
                      const errorRow = rowErrors ? "bg-danger-soft/40 hover:bg-danger-soft/60" : undefined;
                      return (
                        <Fragment key={row.line}>
                          <Tr className={cn(errorRow, rowErrors && "max-md:[&>td]:border-b-0")}>
                            <Td className="text-right font-mono text-ui-sm text-ink-muted tabular-nums">{row.line}</Td>
                            <Td className="font-medium whitespace-nowrap">{rowName || <span className="text-ink-muted">—</span>}</Td>
                            <Td className="text-ink-muted">{type || "—"}</Td>
                            <Td className="font-mono text-ui-sm whitespace-nowrap text-ink-muted">{address || "—"}</Td>
                            <Td className="hidden min-w-56 md:table-cell">{result}</Td>
                          </Tr>
                          {/* Narrow screens: the reason sits under the row, not in a column off-screen. */}
                          {rowErrors && (
                            <Tr className={cn(errorRow, "md:hidden")}>
                              <Td colSpan={4} className="h-auto pt-0 pb-3 pl-19">
                                {result}
                              </Td>
                            </Tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </AdminTable>
              )}
            </div>
          </Card>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <AdminButton variant="ghost" onClick={() => router.push("/admin/swarms")}>
              Cancel
            </AdminButton>
            <AdminButton type="submit" variant="primary" disabled={pending || !clientValid || !SUPABASE_CONFIGURED}>
              {pending ? "Uploading…" : "Create swarm"}
            </AdminButton>
          </div>
        </div>

        <aside className="flex flex-col gap-4">
          <Card title="CSV format" actions={<AdminButton size="sm" variant="ghost" onClick={downloadExample}>Download example</AdminButton>}>
            <pre className="overflow-x-auto border-b border-line bg-surface-sunken px-4 py-3 font-mono text-mono-sm leading-5 text-ink">
              {EXAMPLE}
            </pre>
            <ul className="flex list-disc flex-col gap-1.5 py-3 pr-4 pl-8 text-ui-sm text-ink-muted">
              <li>
                The first line is the header: <code className="font-mono text-ink">naam,type,adres</code>
              </li>
              <li>
                <code className="font-mono text-ink">type</code> is <code className="font-mono text-ink">real</code> or{" "}
                <code className="font-mono text-ink">virtual</code>
              </li>
              <li>A real drone needs an address, a virtual drone has none</li>
              <li>
                Addresses look like <code className="font-mono text-ink">radio://0/80/2M/E7E7E7E7E1</code>
              </li>
              <li>Names are unique in the swarm, addresses across all swarms</li>
              <li>Comma or semicolon, at most {MAX_DRONES_PER_SWARM} drones</li>
            </ul>
          </Card>
        </aside>
      </form>
    </AdminPage>
  );
}
