"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { SUPABASE_CONFIGURED } from "@/components/admin/useDroneLogs";
import { mockDrones, mockSwarms } from "@/lib/mocks";
import { supabase } from "@/lib/supabase";
import { droneSchema, type Drone } from "@/lib/types";

/** database: the rows of the swarm. mock: no Supabase or no drones found, so the mock swarm (1 real, 49 virtual). */
export type SwarmDronesSource = "database" | "mock";

export type SwarmDrones = { drones: Drone[]; source: SwarmDronesSource } | null;

const MOCK: SwarmDrones = { drones: mockDrones, source: "mock" };
const MOCKS = new Map<string, SwarmDrones>(mockSwarms.map(({ swarm, drones }) => [swarm.id, { drones, source: "mock" }]));

/** The mock copy of this swarm (demo or outdoor), else the demo swarm. */
function mockFor(swarmId: string): SwarmDrones {
  return MOCKS.get(swarmId) ?? MOCK;
}

/**
 * The drones of a swarm from the `drones` table (CSV upload in /admin, or the
 * demo swarm of supabase/seed.sql), real drones first. Null while loading;
 * without Supabase, or when the swarm has no drones, the mock swarm.
 */
export function useSwarmDrones(swarmId: string): SwarmDrones {
  const [loaded, setLoaded] = useState<{ swarmId: string; result: SwarmDrones } | null>(null);

  useEffect(() => {
    if (!SUPABASE_CONFIGURED) return;
    let active = true;
    supabase()
      .from("drones")
      .select("*")
      .eq("swarm_id", swarmId)
      .order("created_at")
      .then(({ data, error }) => {
        if (!active) return;
        if (error) console.warn("drones select failed", error.message);
        const rows = z.array(droneSchema).safeParse(data ?? []);
        const drones = rows.success
          ? [...rows.data].sort((a, b) => Number(b.type === "real") - Number(a.type === "real"))
          : [];
        setLoaded({ swarmId, result: drones.length > 0 ? { drones, source: "database" } : mockFor(swarmId) });
      });
    return () => {
      active = false;
    };
  }, [swarmId]);

  if (!SUPABASE_CONFIGURED) return mockFor(swarmId);
  return loaded?.swarmId === swarmId ? loaded.result : null;
}
