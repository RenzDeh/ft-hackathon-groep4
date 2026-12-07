import type { Metadata } from "next";
import { Suspense } from "react";
import { PlayerJoin } from "./PlayerJoin";

export const metadata: Metadata = {
  title: "Join · Drone Draw",
};

/** Player app (phone): join with a name, wait in the lobby. */
export default function PlayPage({ params }: PageProps<"/play/[code]">) {
  return (
    <Suspense
      fallback={
        <p role="status" className="p-6 text-body text-on-sky-muted">
          Finding your game…
        </p>
      }
    >
      <Join params={params} />
    </Suspense>
  );
}

async function Join({ params }: { params: PageProps<"/play/[code]">["params"] }) {
  const { code } = await params;
  return <PlayerJoin code={decodeURIComponent(code).trim().toUpperCase()} />;
}
