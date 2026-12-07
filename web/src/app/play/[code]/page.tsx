import { Suspense } from "react";

/** PWA voor spelers (gsm): joinen, tekenen, raden. */
export default function PlayPage({ params }: PageProps<"/play/[code]">) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Suspense fallback={<h1 className="text-2xl font-bold">Speler</h1>}>
        <Title params={params} />
      </Suspense>
    </main>
  );
}

async function Title({ params }: { params: PageProps<"/play/[code]">["params"] }) {
  const { code } = await params;
  return <h1 className="text-2xl font-bold">Speler · game {code}</h1>;
}
