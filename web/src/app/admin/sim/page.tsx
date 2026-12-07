import type { Metadata } from "next";
import { SwarmSim } from "@/components/sim/SwarmSim";
import { mockDrones } from "@/lib/mocks";

export const metadata: Metadata = {
  title: "Sim preview · Drone Draw",
};

/**
 * Temporary preview of the 3D sim with the mock swarm, until the sim sits in
 * the host screen and the admin. Not linked from anywhere.
 */
export default function SimPreviewPage() {
  return (
    // The sim fills the whole screen: only its toolbar (counts and the View button) sits above it.
    <main className="h-dvh">
      <h1 className="sr-only">Sim preview with the mock swarm</h1>
      <SwarmSim drones={mockDrones} />
    </main>
  );
}
