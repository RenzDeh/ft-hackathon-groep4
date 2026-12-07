import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_BRIDGE_ID, type CsvDrone, type CsvError } from "./csv";

/* What the upload (POST) and the edit (PUT) of a swarm share: the body, the errors and the checks. */

/** The body of an upload or an edit: the full CSV each time. */
export const swarmInputSchema = z.object({
  name: z.string().trim().min(1, "Give the swarm a name").max(50, "The swarm name is longer than 50 characters"),
  bridgeId: z.string().trim().min(1).max(50).optional(),
  csv: z.string().min(1, "The CSV is empty"),
});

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

export function fail(status: number, message: string, errors: CsvError[] = []) {
  return Response.json({ ok: false, message, errors }, { status });
}

/** A failed read: 502 with a readable message. */
export function failRead(error: PgError) {
  return fail(502, readableDbError(error));
}

/** A failed write: 409 when a unique constraint said no (a name or address in use), otherwise 502. */
export function failWrite(error: PgError) {
  return fail(error.code === "23505" ? 409 : 502, readableDbError(error));
}

/** Only a swarm with a real drone talks to a bridge. */
export function bridgeIdFor(drones: CsvDrone[], bridgeId: string | undefined): string | null {
  return drones.some((d) => d.type === "real") ? (bridgeId ?? DEFAULT_BRIDGE_ID) : null;
}

/**
 * The 409 when another swarm already uses one of the CSV's addresses, with the CSV line of each;
 * null when they are all free. `exceptSwarm`: the swarm being edited, its own addresses are fine.
 */
export async function takenAddresses(
  db: SupabaseClient,
  csvText: string,
  drones: CsvDrone[],
  exceptSwarm?: string,
): Promise<Response | null> {
  const uris = drones.flatMap((d) => (d.uri ? [d.uri] : []));
  if (uris.length === 0) return null;
  let query = db.from("drones").select("uri, name").in("uri", uris);
  if (exceptSwarm) query = query.neq("swarm_id", exceptSwarm);
  const taken = await query;
  if (taken.error) return failRead(taken.error);
  if (taken.data.length === 0) return null;
  const lines = csvText.split(/\r?\n/);
  const errors = taken.data.map((t) => ({
    line: lines.findIndex((l) => l.includes(t.uri as string)) + 1,
    message: `address ${t.uri} is already used by "${t.name}" in another swarm`,
  }));
  return fail(409, "Some addresses are already in use", errors);
}
