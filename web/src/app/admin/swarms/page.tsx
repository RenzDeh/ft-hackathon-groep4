import type { Metadata } from "next";
import { SwarmList } from "./SwarmList";

export const metadata: Metadata = { title: "Swarms" };

export default function SwarmsPage() {
  return <SwarmList />;
}
