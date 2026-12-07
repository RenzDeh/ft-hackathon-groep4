import { connection } from "next/server";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { missingServiceKey, supabaseService } from "@/lib/supabaseServer";
import { droneSchema, swarmSchema } from "@/lib/types";
import { isAdmin, unauthorized } from "../admin/auth";
import { parseSwarmCsv } from "./csv";
import { bridgeIdFor, fail, failRead, failWrite, swarmInputSchema, takenAddresses } from "./db";

const swarmWithDronesSchema = swarmSchema.extend({
  drones: z.array(droneSchema.pick({ id: true, name: true, type: true, uri: true })),
});

export type SwarmWithDrones = z.infer<typeof swarmWithDronesSchema>;

export async function GET() {
  await connection();
  const { data, error } = await supabase()
    .from("swarms")
    .select("id, name, bridge_id, created_at, drones(id, name, type, uri)")
    .order("name")
    .order("created_at", { referencedTable: "drones" });
  if (error) return failRead(error);
  const swarms = z.array(swarmWithDronesSchema).safeParse(data);
  if (!swarms.success) return fail(502, "The database returned unexpected data");
  return Response.json({ ok: true, swarms: swarms.data });
}

export async function POST(request: Request) {
  if (!(await isAdmin())) return unauthorized();
  const body = await request.json().catch(() => null);
  const input = swarmInputSchema.safeParse(body);
  if (!input.success) return fail(400, input.error.issues[0]?.message ?? "Invalid request");

  const csv = parseSwarmCsv(input.data.csv);
  if (!csv.ok) return fail(422, "The CSV has errors", csv.errors);

  // Both checks at once; the name error still comes first.
  // Writes need the service_role key: the anon key may only read.
  const db = supabaseService();
  if (!db) return missingServiceKey();
  const [existingName, taken] = await Promise.all([
    db.from("swarms").select("id").eq("name", input.data.name).maybeSingle(),
    takenAddresses(db, input.data.csv, csv.drones),
  ]);
  if (existingName.error) return failRead(existingName.error);
  if (existingName.data) return fail(409, "A swarm with this name already exists");
  if (taken) return taken;

  const swarm = await db
    .from("swarms")
    .insert({ name: input.data.name, bridge_id: bridgeIdFor(csv.drones, input.data.bridgeId) })
    .select("id, name, bridge_id, created_at")
    .single();
  if (swarm.error) return failWrite(swarm.error);

  const drones = await db
    .from("drones")
    .insert(csv.drones.map((d) => ({ swarm_id: swarm.data.id, name: d.name, type: d.type, uri: d.uri })))
    .select("id, name, type, uri");
  if (drones.error) {
    await db.from("swarms").delete().eq("id", swarm.data.id);
    return failWrite(drones.error);
  }

  return Response.json({ ok: true, swarm: { ...swarm.data, drones: drones.data } }, { status: 201 });
}
