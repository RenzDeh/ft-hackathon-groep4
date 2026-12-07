import type { Metadata } from "next";
import { SwarmForm } from "../SwarmForm";

export const metadata: Metadata = { title: "New swarm" };

export default function NewSwarmPage() {
  return <SwarmForm />;
}
