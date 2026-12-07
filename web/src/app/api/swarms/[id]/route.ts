import { connection } from "next/server";
import { z } from "zod";
import { missingServiceKey, supabaseService } from "@/lib/supabaseServer";
import type { Drone } from "@/lib/types";
import { isAdmin, unauthorized } from "../../admin/auth";
import { parseSwarmCsv, type CsvDrone } from "../csv";
import { bridgeIdFor, fail, failRead, failWrite, swarmInputSchema, takenAddresses } from "../db";

/*
 * Edit a swarm: its name, bridge id and drones (the full CSV again, like the upload).
 * Drones are matched by name: a drone that keeps its name keeps its id (and so its logs),
 * a new name is a new drone, a name that is gone is deleted (with its logs).
 */

type DbDrone = Pick<Drone, "id" | "name" | "type" | "uri">;

/** Which drones are new, changed (same name, other type or address) or removed. */
function diffDrones(current: DbDrone[], next: CsvDrone[]) {
  const byName = new Map(current.map((d) => [d.name, d]));
  const nextNames = new Set(next.map((d) => d.name));
  const added = next.filter((d) => !byName.has(d.name));
  const changed = next.flatMap((d) => {
    const old = byName.get(d.name);
    return old && (old.type !== d.type || old.uri !== d.uri) ? [{ id: old.id, oldUri: old.uri, ...d }] : [];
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
  const input = swarmInputSchema.safeParse(body);
  if (!input.success) return fail(400, input.error.issues[0]?.message ?? "Invalid request");

  const csv = parseSwarmCsv(input.data.csv);
  if (!csv.ok) return fail(422, "The CSV has errors", csv.errors);

  // The three checks at once; the errors still come in the same order (missing, name, addresses).
  // Writes need the service_role key: the anon key may only read.
  const db = supabaseService();
  if (!db) return missingServiceKey();
  const [existing, sameName, taken] = await Promise.all([
    db.from("swarms").select("id, drones(id, name, type, uri)").eq("id", id).maybeSingle(),
    db.from("swarms").select("id").eq("name", input.data.name).neq("id", id).maybeSingle(),
    takenAddresses(db, input.data.csv, csv.drones, id),
  ]);
  if (existing.error) return failRead(existing.error);
  if (!existing.data) return fail(404, "This swarm does not exist");
  if (sameName.error) return failRead(sameName.error);
  if (sameName.data) return fail(409, "A swarm with this name already exists");
  if (taken) return taken;
  const current = existing.data.drones as DbDrone[];

  const swarm = await db
    .from("swarms")
    .update({ name: input.data.name, bridge_id: bridgeIdFor(csv.drones, input.data.bridgeId) })
    .eq("id", id)
    .select("id, name, bridge_id, created_at")
    .single();
  if (swarm.error) return failWrite(swarm.error);

  const { added, changed, removed } = diffDrones(current, csv.drones);

  // Removed drones first, so their names and addresses are free for the others.
  if (removed.length > 0) {
    const gone = await db.from("drones").delete().in("id", removed.map((d) => d.id));
    if (gone.error) return failRead(gone.error);
  }

  // Changed drones drop their address first, so two drones can swap addresses without a conflict.
  const moving = changed.filter((d) => d.oldUri !== d.uri);
  if (moving.length > 0) {
    const cleared = await db.from("drones").update({ type: "virtual", uri: null }).in("id", moving.map((d) => d.id));
    if (cleared.error) return failRead(cleared.error);
  }
  // After the clear no two updates want the same address, so they can run at once.
  const saved = await Promise.all(
    changed.map((drone) => db.from("drones").update({ type: drone.type, uri: drone.uri }).eq("id", drone.id)),
  );
  const savedError = saved.find((s) => s.error)?.error;
  if (savedError) return failWrite(savedError);

  if (added.length > 0) {
    const inserted = await db
      .from("drones")
      .insert(added.map((d) => ({ swarm_id: id, name: d.name, type: d.type, uri: d.uri })));
    if (inserted.error) return failWrite(inserted.error);
  }

  return Response.json({
    ok: true,
    swarm: swarm.data,
    changes: { added: added.length, changed: changed.length, removed: removed.length },
  });
}
