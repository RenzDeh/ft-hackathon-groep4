import type { Metadata } from "next";
import Link from "next/link";
import { HostSetup } from "./HostSetup";

export const metadata: Metadata = {
  title: "Host a game · Drone Draw",
};

export default function HostSetupPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-12 lg:py-12">
      <header className="flex flex-col gap-2">
        <Link href="/" className="w-fit text-label text-ink-muted hover:text-ink">
          ← Drone Draw
        </Link>
        <h1 className="font-display text-heading-1 lg:text-display-lg">Host a game</h1>
      </header>
      <HostSetup />
    </main>
  );
}
