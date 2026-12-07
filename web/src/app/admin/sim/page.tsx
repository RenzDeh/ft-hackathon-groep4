import type { Metadata } from "next";
import { SimDemo } from "./SimDemo";

export const metadata: Metadata = {
  title: "Sim preview · Drone Draw",
};

/**
 * Temporary preview of the 3D sim with the mock swarm, until the sim sits in
 * the host screen and the admin. Not linked from anywhere.
 */
export default function SimPreviewPage() {
  return (
    // The sim fills the whole screen; the demo controls sit behind a button in its toolbar.
    <main className="h-dvh">
      <h1 className="sr-only">Sim preview with the mock swarm</h1>
      <SimDemo />
    </main>
  );
}
