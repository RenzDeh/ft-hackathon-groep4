"use client";

import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { z } from "zod";
import { mockSwarms } from "@/lib/mocks";
import { droneTypeSchema, swarmSchema } from "@/lib/types";
import { SUPABASE_CONFIGURED } from "./useDroneLogs";

/*
 * The swarms with their drones from GET /api/swarms, fetched once for the
 * whole admin (sidebar, overview, swarms, logs) and shared through context.
 * Without Supabase: the mock swarm of lib/mocks.ts, marked as mock data.
 */

const adminSwarmSchema = swarmSchema.extend({
  drones: z.array(
    z.object({
      id: z.guid(),
      name: z.string(),
      type: droneTypeSchema,
      uri: z.string().nullable(),
    }),
  ),
});
export type AdminSwarm = z.infer<typeof adminSwarmSchema>;

const responseSchema = z.union([
  z.object({ ok: z.literal(true), swarms: z.array(adminSwarmSchema) }),
  z.object({ ok: z.literal(false), message: z.string() }),
]);

export type SwarmsSource = "database" | "mock";

type SwarmsState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; swarms: AdminSwarm[]; source: SwarmsSource };

type SwarmsValue = SwarmsState & { reload: () => void };

const MOCK_SWARMS: AdminSwarm[] = mockSwarms.map(({ swarm, drones }) => ({
  ...swarm,
  drones: drones.map(({ id, name, type, uri }) => ({ id, name, type, uri })),
}));

const SwarmsContext = createContext<SwarmsValue | null>(null);

/** Outside the provider (a segment rendered on its own while prerendering): loading. */
const OUTSIDE: SwarmsValue = { status: "loading", reload: () => {} };

export function useSwarms(): SwarmsValue {
  return use(SwarmsContext) ?? OUTSIDE;
}

export function SwarmsProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SwarmsState>(
    SUPABASE_CONFIGURED ? { status: "loading" } : { status: "ready", swarms: MOCK_SWARMS, source: "mock" },
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!SUPABASE_CONFIGURED) return;
    let active = true;
    fetch("/api/swarms", { cache: "no-store" })
      .then(async (response) => {
        const body = responseSchema.safeParse(await response.json().catch(() => null));
        if (!active) return;
        if (!body.success) setState({ status: "error", message: `Unexpected answer from the server (HTTP ${response.status})` });
        else if (!body.data.ok) setState({ status: "error", message: body.data.message });
        else setState({ status: "ready", swarms: body.data.swarms, source: "database" });
      })
      .catch(() => {
        if (active) setState({ status: "error", message: "Could not reach the server" });
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const reload = useCallback(() => {
    if (!SUPABASE_CONFIGURED) return;
    setState((current) => (current.status === "ready" ? current : { status: "loading" }));
    setAttempt((a) => a + 1);
  }, []);

  const value = useMemo(() => ({ ...state, reload }), [state, reload]);
  return <SwarmsContext value={value}>{children}</SwarmsContext>;
}

export function countDrones(swarm: AdminSwarm) {
  const real = swarm.drones.filter((d) => d.type === "real").length;
  return { total: swarm.drones.length, real, virtual: swarm.drones.length - real };
}
