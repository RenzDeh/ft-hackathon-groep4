import { Suspense } from "react";

/** Hostscherm (projector): QR-code, game-instellingen, 3D-zwerm live. */
export default function HostPage({ params }: PageProps<"/host/[code]">) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Suspense fallback={<h1 className="text-2xl font-bold">Host</h1>}>
        <Title params={params} />
      </Suspense>
    </main>
  );
}

async function Title({ params }: { params: PageProps<"/host/[code]">["params"] }) {
  const { code } = await params;
  return <h1 className="text-2xl font-bold">Host · game {code}</h1>;
}
