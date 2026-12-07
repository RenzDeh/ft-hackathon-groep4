import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingState } from "@/components/admin/AdminStates";
import { LogsView } from "./LogsView";

export const metadata: Metadata = { title: "Logs" };

export default function LogsPage() {
  // LogsView reads ?swarm= (request data), so it renders inside Suspense.
  return (
    <Suspense fallback={<LoadingState label="Loading logs…" />}>
      <LogsView />
    </Suspense>
  );
}
