import { z } from "zod";
import { mockDrones, mockSwarm } from "@/lib/mocks";
import { supabase } from "@/lib/supabase";
import { droneSchema, droneTypeSchema, type Drone } from "@/lib/types";

export type SwarmOption = {
  id: string;
  name: string;
  total: number;
  real: number;
  virtual: number;
};

export type SwarmList = {
  swarms: SwarmOption[];
  source: "database" | "mock";
};

const swarmRowSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  drones: z.array(z.object({ type: droneTypeSchema })),
});

function toOption(id: string, name: string, types: string[]): SwarmOption {
  const real = types.filter((type) => type === "real").length;
  return { id, name, total: types.length, real, virtual: types.length - real };
}

const mockList: SwarmList = {
  swarms: [toOption(mockSwarm.id, mockSwarm.name, mockDrones.map((drone) => drone.type))],
  source: "mock",
};

export async function fetchSwarms(): Promise<SwarmList> {
  try {
    const { data, error } = await supabase()
      .from("swarms")
      .select("id, name, drones(type)")
      .order("name");
    if (error) throw error;
    const rows = z.array(swarmRowSchema).parse(data);
    const swarms = rows
      .map((row) => toOption(row.id, row.name, row.drones.map((drone) => drone.type)))
      .filter((swarm) => swarm.total > 0);
    return swarms.length > 0 ? { swarms, source: "database" } : mockList;
  } catch {
    return mockList;
  }
}

/** The drones of the swarm the host picked, for the 3D sim. No database or no rows: the mock swarm. */
export async function fetchSwarmDrones(swarmId: string): Promise<Drone[]> {
  if (swarmId === mockSwarm.id) return mockDrones;
  try {
    const { data, error } = await supabase()
      .from("drones")
      .select("*")
      .eq("swarm_id", swarmId)
      .order("created_at")
      .order("name");
    if (error) throw error;
    const rows = z.array(droneSchema).parse(data);
    return rows.length > 0 ? rows : mockDrones;
  } catch {
    return mockDrones;
  }
}
