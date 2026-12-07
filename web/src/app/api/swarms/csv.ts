import { z } from "zod";
import { droneTypeSchema, type DroneType } from "@/lib/types";

export const MAX_DRONES_PER_SWARM = 200;
export const DEFAULT_BRIDGE_ID = "bridge-1";

const HEADERS = [
  ["naam", "type", "adres"],
  ["name", "type", "address"],
  ["name", "type", "uri"],
];

const radioUriSchema = z
  .string()
  .regex(/^radio:\/\/\d+\/\d+\/(250K|1M|2M)(\/[0-9A-Fa-f]{10})?$/, "address must look like radio://0/80/2M/E7E7E7E7E1");

const csvDroneSchema = z
  .object({
    name: z.string().min(1, "name is empty").max(50, "name is longer than 50 characters"),
    type: droneTypeSchema,
    uri: radioUriSchema.nullable(),
  })
  .superRefine((drone, ctx) => {
    if (drone.type === "real" && drone.uri === null) {
      ctx.addIssue({ code: "custom", path: ["uri"], message: "a real drone needs an address" });
    }
    if (drone.type === "virtual" && drone.uri !== null) {
      ctx.addIssue({ code: "custom", path: ["uri"], message: "a virtual drone can't have an address" });
    }
  });

export type CsvDrone = { name: string; type: DroneType; uri: string | null };
export type CsvError = { line: number; message: string };
export type CsvResult = { ok: true; drones: CsvDrone[] } | { ok: false; errors: CsvError[] };

function splitLine(line: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"' && quoted && line[i + 1] === '"') {
      cell += '"';
      i++;
    } else if (c === '"') {
      quoted = !quoted;
    } else if ((c === "," || c === ";") && !quoted) {
      cells.push(cell);
      cell = "";
    } else {
      cell += c;
    }
  }
  cells.push(cell);
  return cells.map((v) => v.trim());
}

export function parseSwarmCsv(text: string): CsvResult {
  const lines = text
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .map((content, i) => ({ line: i + 1, content }))
    .filter((l) => l.content.trim() !== "");

  if (lines.length === 0) return { ok: false, errors: [{ line: 1, message: "The file is empty" }] };

  const header = splitLine(lines[0].content).map((h) => h.toLowerCase());
  const validHeader = HEADERS.some((h) => h.length === header.length && h.every((v, i) => v === header[i]));
  if (!validHeader) {
    return { ok: false, errors: [{ line: lines[0].line, message: "The first line must be: naam,type,adres" }] };
  }

  const rows = lines.slice(1);
  if (rows.length === 0) return { ok: false, errors: [{ line: lines[0].line, message: "The file has no drones" }] };
  if (rows.length > MAX_DRONES_PER_SWARM) {
    return { ok: false, errors: [{ line: rows[0].line, message: `A swarm can have at most ${MAX_DRONES_PER_SWARM} drones` }] };
  }

  const errors: CsvError[] = [];
  const drones: CsvDrone[] = [];
  const names = new Map<string, number>();
  const uris = new Map<string, number>();

  for (const row of rows) {
    const cells = splitLine(row.content);
    if (cells.length < 2 || cells.length > 3) {
      errors.push({ line: row.line, message: `Expected 3 columns (naam,type,adres), found ${cells.length}` });
      continue;
    }
    const [name, type, uri = ""] = cells;
    const sameName = names.get(name);
    if (name && sameName) errors.push({ line: row.line, message: `name "${name}" is already used on line ${sameName}` });
    else if (name) names.set(name, row.line);

    const parsed = csvDroneSchema.safeParse({ name, type: type.toLowerCase(), uri: uri === "" ? null : uri });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const message = issue.path[0] === "type" ? `type must be "virtual" or "real", not "${type}"` : issue.message;
        errors.push({ line: row.line, message });
      }
      continue;
    }

    const drone = parsed.data;
    if (drone.uri) {
      const sameUri = uris.get(drone.uri);
      if (sameUri) errors.push({ line: row.line, message: `address ${drone.uri} is already used on line ${sameUri}` });
      else uris.set(drone.uri, row.line);
    }

    drones.push(drone);
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, drones };
}
