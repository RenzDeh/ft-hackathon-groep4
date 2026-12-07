import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingState } from "@/components/admin/AdminStates";
import { SwarmDetail } from "./SwarmDetail";

export const metadata: Metadata = { title: "Swarm" };

/** The id is request data (no generateStaticParams), so it is read inside Suspense. */
export default function SwarmPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<LoadingState label="Loading swarm…" />}>
      {params.then(({ id }) => (
        <SwarmDetail id={id} />
      ))}
    </Suspense>
  );
}
