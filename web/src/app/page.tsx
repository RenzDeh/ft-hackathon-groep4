import Link from "next/link";
import { JoinForm } from "./JoinForm";

const swarm = [
  [0, 3], [1, 2], [2, 1], [3, 1], [4, 2], [5, 1], [6, 0],
];

function SwarmMark() {
  return (
    <svg viewBox="0 0 168 96" className="h-16 w-auto" aria-hidden>
      {Array.from({ length: 7 * 4 }, (_, i) => {
        const col = i % 7;
        const row = Math.floor(i / 7);
        const lit = swarm.some(([c, r]) => c === col && r === row);
        return (
          <circle
            key={i}
            cx={12 + col * 24}
            cy={12 + row * 24}
            r={lit ? 7 : 3}
            className={lit ? "fill-brand-ink" : "fill-line-strong"}
          />
        );
      })}
    </svg>
  );
}

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-10 px-4 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-12">
      <header className="flex flex-col gap-4">
        <SwarmMark />
        <h1 className="font-display text-heading-1 sm:text-display-lg">Drone Draw</h1>
        <p className="max-w-xl text-body text-ink-muted sm:text-body-lg">
          Draw on your phone. A drone swarm draws it in the sky. The others guess what it is.
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        <section
          aria-labelledby="join-title"
          className="flex flex-col gap-4 rounded-lg border border-line bg-surface-raised p-4 sm:p-6"
        >
          <div className="flex flex-col gap-1">
            <h2 id="join-title" className="font-display text-heading-3">
              Join a game
            </h2>
            <p className="text-body text-ink-muted">Enter the code on the big screen.</p>
          </div>
          <JoinForm />
        </section>

        <section
          aria-labelledby="host-title"
          className="flex flex-col justify-between gap-4 rounded-lg border border-line bg-surface-raised p-4 sm:p-6"
        >
          <div className="flex flex-col gap-1">
            <h2 id="host-title" className="font-display text-heading-3">
              Host a game
            </h2>
            <p className="text-body text-ink-muted">
              Run the game on a laptop or projector. Pick a swarm, invite players and watch the drones draw.
            </p>
          </div>
          <Link
            href="/host"
            className="inline-flex min-h-tap-lg w-full items-center justify-center rounded-md border border-line-strong bg-surface text-[18px] leading-6 font-semibold text-ink transition-transform duration-120 ease-out active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100"
          >
            Host a game
          </Link>
        </section>
      </div>
    </main>
  );
}
