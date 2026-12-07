import type { Metadata } from "next";
import Link from "next/link";
import { SwarmStar } from "@/components/ui/DroneLogo";
import { HostSetup } from "./HostSetup";

export const metadata: Metadata = {
  title: "Host a game · Drone Draw",
};

export default function HostSetupPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-10 lg:gap-8 lg:py-10">
      <header className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <Link href="/" className="w-fit text-label text-on-sky-muted hover:text-on-sky">
            ← Drone Draw
          </Link>
          <h1 className="font-display text-heading-1 [paint-order:stroke_fill] [text-shadow:0_5px_0_var(--ink)] [-webkit-text-stroke:8px_var(--ink)] lg:text-display-lg">
            Host a game
          </h1>
        </div>
        <SwarmStar className="size-16 shrink-0 sm:size-24" />
      </header>
      <HostSetup />
    </main>
  );
}
