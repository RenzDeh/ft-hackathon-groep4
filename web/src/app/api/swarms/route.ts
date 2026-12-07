import { connection } from "next/server";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { missingServiceKey, supabaseService } from "@/lib/supabaseServer";
import { droneTypeSchema } from "@/lib/types";
import { isAdmin, unauthorized } from "../admin/auth";
import { DEFAULT_BRIDGE_ID, parseSwarmCsv, type CsvError } from "./csv";

const uploadSchema = z.object({
  name: z.string().trim().min(1, "Give the swarm a name").max(50, "The swarm name is longer than 50 characters"),
  bridgeId: z.string().trim().min(1).max(50).optional(),
  csv: z.string().min(1, "The CSV is empty"),
});

const swarmWithDronesSchema = z.object({
  id: z.guid(),
  name: z.string(),
  bridge_id: z.string().nullable(),
  created_at: z.string(),
  drones: z.array(
    z.object({
      id: z.guid(),
      name: z.string(),
      type: droneTypeSchema,
      uri: z.string().nullable(),
    }),
  ),
});

export type SwarmWithDrones = z.infer<typeof swarmWithDronesSchema>;

type PgError = { code?: string; message?: string; details?: string };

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

export async function GET() {
  await connection();
  const { data, error } = await supabase()
    .from("swarms")
    .select("id, name, bridge_id, created_at, drones(id, name, type, uri)")
    .order("name")
    .order("created_at", { referencedTable: "drones" });
  if (error) return fail(502, readableDbError(error));
  const swarms = z.array(swarmWithDronesSchema).safeParse(data);
  if (!swarms.success) return fail(502, "The database returned unexpected data");
  return Response.json({ ok: true, swarms: swarms.data });
}

export async function POST(request: Request) {
  if (!(await isAdmin())) return unauthorized();
  const body = await request.json().catch(() => null);
  const input = uploadSchema.safeParse(body);
  if (!input.success) return fail(400, input.error.issues[0]?.message ?? "Invalid request");

  const csv = parseSwarmCsv(input.data.csv);
  if (!csv.ok) return fail(422, "The CSV has errors", csv.errors);

  // Writes need the service_role key: the anon key may only read.
  const db = supabaseService();
  if (!db) return missingServiceKey();
  const uris = csv.drones.flatMap((d) => (d.uri ? [d.uri] : []));

  const existingName = await db.from("swarms").select("id").eq("name", input.data.name).maybeSingle();
  if (existingName.error) return fail(502, readableDbError(existingName.error));
  if (existingName.data) return fail(409, "A swarm with this name already exists");

  if (uris.length > 0) {
    const taken = await db.from("drones").select("uri, name").in("uri", uris);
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
    .insert({ name: input.data.name, bridge_id: hasReal ? (input.data.bridgeId ?? DEFAULT_BRIDGE_ID) : null })
    .select("id, name, bridge_id, created_at")
    .single();
  if (swarm.error) return fail(swarm.error.code === "23505" ? 409 : 502, readableDbError(swarm.error));

  const drones = await db
    .from("drones")
    .insert(csv.drones.map((d) => ({ swarm_id: swarm.data.id, name: d.name, type: d.type, uri: d.uri })))
    .select("id, name, type, uri");
  if (drones.error) {
    await db.from("swarms").delete().eq("id", swarm.data.id);
    return fail(drones.error.code === "23505" ? 409 : 502, readableDbError(drones.error));
  }

  return Response.json({ ok: true, swarm: { ...swarm.data, drones: drones.data } }, { status: 201 });
}
