import { connection } from "next/server";
import { z } from "zod";
import { missingServiceKey, supabaseService } from "@/lib/supabaseServer";
import { isAdmin, unauthorized } from "../../admin/auth";
import { DEFAULT_BRIDGE_ID, parseSwarmCsv, type CsvDrone, type CsvError } from "../csv";

/*
 * Edit a swarm: its name, bridge id and drones (the full CSV again, like the upload).
 * Drones are matched by name: a drone that keeps its name keeps its id (and so its logs),
 * a new name is a new drone, a name that is gone is deleted (with its logs).
 */

const editSchema = z.object({
  name: z.string().trim().min(1, "Give the swarm a name").max(50, "The swarm name is longer than 50 characters"),
  bridgeId: z.string().trim().min(1).max(50).optional(),
  csv: z.string().min(1, "The CSV is empty"),
});

type PgError = { code?: string; message?: string; details?: string };
type DbDrone = { id: string; name: string; type: string; uri: string | null };

function readableDbError(error: PgError): string {
  const text = `${error.message ?? ""} ${error.details ?? ""}`;
  if (error.code === "23505" && text.includes("swarms_name_key")) return "A swarm with this name already exists";
  if (error.code === "23505" && text.includes("drones_uri_unique")) return "One of the addresses is already used by a drone in another swarm";
  if (error.code === "23505" && text.includes("drones_swarm_id_name_key")) return "Two drones in this swarm have the same name";
  if (error.code === "23514" && text.includes("drones_uri_matches_type")) return "A real drone needs an address and a virtual drone can't have one";
  if (error.code === "23514") return "A value is not allowed by the database";
  return "Saving to the database failed";
}

function fail(status: number, message: string, errors: CsvError[] = []) {
  return Response.json({ ok: false, message, errors }, { status });
}

/** Which drones are new, changed (same name, other type or address) or removed. */
function diffDrones(current: DbDrone[], next: CsvDrone[]) {
  const byName = new Map(current.map((d) => [d.name, d]));
  const nextNames = new Set(next.map((d) => d.name));
  const added = next.filter((d) => !byName.has(d.name));
  const changed = next.flatMap((d) => {
    const old = byName.get(d.name);
    return old && (old.type !== d.type || old.uri !== d.uri) ? [{ id: old.id, ...d }] : [];
  });
  const removed = current.filter((d) => !nextNames.has(d.name));
  return { added, changed, removed };
}

export async function PUT(request: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  if (!(await isAdmin())) return unauthorized();
  const { id } = await ctx.params;
  if (!z.guid().safeParse(id).success) return fail(404, "This swarm does not exist");

  const body = await request.json().catch(() => null);
  const input = editSchema.safeParse(body);
  if (!input.success) return fail(400, input.error.issues[0]?.message ?? "Invalid request");

  const csv = parseSwarmCsv(input.data.csv);
  if (!csv.ok) return fail(422, "The CSV has errors", csv.errors);

  // Writes need the service_role key: the anon key may only read.
  const db = supabaseService();
  if (!db) return missingServiceKey();
  const existing = await db.from("swarms").select("id, drones(id, name, type, uri)").eq("id", id).maybeSingle();
  if (existing.error) return fail(502, readableDbError(existing.error));
  if (!existing.data) return fail(404, "This swarm does not exist");
  const current = existing.data.drones as DbDrone[];

  const sameName = await db.from("swarms").select("id").eq("name", input.data.name).neq("id", id).maybeSingle();
  if (sameName.error) return fail(502, readableDbError(sameName.error));
  if (sameName.data) return fail(409, "A swarm with this name already exists");

  const uris = csv.drones.flatMap((d) => (d.uri ? [d.uri] : []));
  if (uris.length > 0) {
    const taken = await db.from("drones").select("uri, name").in("uri", uris).neq("swarm_id", id);
    if (taken.error) return fail(502, readableDbError(taken.error));
    if (taken.data.length > 0) {
      const errors = taken.data.map((t) => ({
        line: input.data.csv.split(/\r?\n/).findIndex((l) => l.includes(t.uri as string)) + 1,
        message: `address ${t.uri} is already used by "${t.name}" in another swarm`,
      }));
      return fail(409, "Some addresses are already in use", errors);
    }
  }

  const hasReal = csv.drones.some((d) => d.type === "real");
  const swarm = await db
    .from("swarms")
    .update({ name: input.data.name, bridge_id: hasReal ? (input.data.bridgeId ?? DEFAULT_BRIDGE_ID) : null })
    .eq("id", id)
    .select("id, name, bridge_id, created_at")
    .single();
  if (swarm.error) return fail(swarm.error.code === "23505" ? 409 : 502, readableDbError(swarm.error));

  const { added, changed, removed } = diffDrones(current, csv.drones);

  // Removed drones first, so their names and addresses are free for the others.
  if (removed.length > 0) {
    const gone = await db.from("drones").delete().in("id", removed.map((d) => d.id));
    if (gone.error) return fail(502, readableDbError(gone.error));
  }

  // Changed drones drop their address first, so two drones can swap addresses without a conflict.
  const moving = changed.filter((d) => current.find((c) => c.id === d.id)?.uri !== d.uri);
  if (moving.length > 0) {
    const cleared = await db.from("drones").update({ type: "virtual", uri: null }).in("id", moving.map((d) => d.id));
    if (cleared.error) return fail(502, readableDbError(cleared.error));
  }
  for (const drone of changed) {
    const saved = await db.from("drones").update({ type: drone.type, uri: drone.uri }).eq("id", drone.id);
    if (saved.error) return fail(saved.error.code === "23505" ? 409 : 502, readableDbError(saved.error));
  }

  if (added.length > 0) {
    const inserted = await db
      .from("drones")
      .insert(added.map((d) => ({ swarm_id: id, name: d.name, type: d.type, uri: d.uri })));
    if (inserted.error) return fail(inserted.error.code === "23505" ? 409 : 502, readableDbError(inserted.error));
  }

  return Response.json({
    ok: true,
    swarm: swarm.data,
    changes: { added: added.length, changed: changed.length, removed: removed.length },
  });
}
