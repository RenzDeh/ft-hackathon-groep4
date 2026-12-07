import type { Metadata } from "next";
import { Suspense } from "react";
import { HostLobby } from "./HostLobby";

export const metadata: Metadata = {
  title: "Lobby · Drone Draw",
};

export default function HostPage({ params }: PageProps<"/host/[code]">) {
  return (
    <Suspense
      fallback={
        <p role="status" className="p-10 text-body-lg text-on-sky-muted">
          Opening the lobby…
        </p>
      }
    >
      <Lobby params={params} />
    </Suspense>
  );
}

async function Lobby({ params }: { params: PageProps<"/host/[code]">["params"] }) {
  const { code } = await params;
  return <HostLobby code={code.toUpperCase()} />;
}
