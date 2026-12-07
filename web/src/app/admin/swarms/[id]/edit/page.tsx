import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingState } from "@/components/admin/AdminStates";
import { EditSwarm } from "./EditSwarm";

export const metadata: Metadata = { title: "Edit swarm" };

/** The id is request data (no generateStaticParams), so it is read inside Suspense. */
export default function EditSwarmPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<LoadingState label="Loading swarm…" />}>
      {params.then(({ id }) => (
        <EditSwarm id={id} />
      ))}
    </Suspense>
  );
}
