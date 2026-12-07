import type { Metadata } from "next";
import { Suspense } from "react";
import { HostRoom } from "../HostRoom";

export const metadata: Metadata = {
  title: "Room · Drone Draw",
};

/** The 3D sim on its own screen: stands in for the real room when there are no real drones. */
export default function RoomPage({ params }: PageProps<"/host/[code]/room">) {
  return (
    <Suspense
      fallback={
        <p role="status" className="p-10 text-body-lg text-on-sky-muted">
          Opening the room…
        </p>
      }
    >
      <Room params={params} />
    </Suspense>
  );
}

async function Room({ params }: { params: PageProps<"/host/[code]/room">["params"] }) {
  const { code } = await params;
  return <HostRoom code={code.toUpperCase()} />;
}
