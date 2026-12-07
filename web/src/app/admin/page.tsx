import type { Metadata } from "next";
import { Overview } from "./Overview";

export const metadata: Metadata = { title: "Overview" };

/** Behind the PIN session, see layout.tsx. */
export const instant = false;

export default function AdminOverviewPage() {
  return <Overview />;
}
