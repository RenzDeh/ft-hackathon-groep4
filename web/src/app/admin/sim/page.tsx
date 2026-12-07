import type { Metadata } from "next";
import { SimDemo } from "./SimDemo";

export const metadata: Metadata = {
  title: "Sim preview · Drone Draw",
};

/**
 * Temporary preview of the 3D sim and the operator tab with the mock swarm,
 * until both sit in the host screen and the admin. Not linked from anywhere.
 */
export default function SimPreviewPage() {
  return (
    // The sim fills the screen; the operator tab and the demo controls sit behind buttons in its toolbar.
    <main className="h-dvh">
      <h1 className="sr-only">Sim and operator tab with the mock swarm</h1>
      <SimDemo />
    </main>
  );
}
