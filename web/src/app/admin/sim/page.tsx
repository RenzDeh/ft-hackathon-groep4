import type { Metadata } from "next";
import { SimDemo } from "./SimDemo";

export const metadata: Metadata = { title: "Simulator" };

/**
 * The 3D sim and the operator tab with the demo swarm, inside the admin shell.
 * The emergency stop stays in the sim's toolbar (and the space bar).
 */
export default function SimPreviewPage() {
  return (
    <div className="flex h-full flex-col">
      <h1 className="sr-only">Simulator: the 3D sim and the operator tab with the demo swarm</h1>
      <SimDemo />
    </div>
  );
}
