import type { Metadata } from "next";
import { NewSwarmForm } from "./NewSwarmForm";

export const metadata: Metadata = { title: "New swarm" };

export default function NewSwarmPage() {
  return <NewSwarmForm />;
}
