import type { Metadata } from "next";
import { SimStage } from "./SimStage";

export const metadata: Metadata = { title: "Simulator" };

/**
 * The 3D sim and the operator tab with the demo swarm, in a card on the admin
 * page, with a Full view that fills the browser window. The emergency stop
 * stays in the sim's toolbar (and the space bar).
 */
export default function SimPreviewPage() {
  return <SimStage />;
}
