import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";
import { DroneLogo, SwarmStar } from "@/components/ui/DroneLogo";
import { Panel } from "@/components/ui/Panel";
import { JoinForm } from "./JoinForm";

const STEPS = [
  { n: "1", title: "Draw", text: "One player draws a secret word on their phone.", color: "bg-yellow" },
  { n: "2", title: "Fly", text: "The drone swarm flies into the shape, light by light.", color: "bg-cyan" },
  { n: "3", title: "Guess", text: "Everyone else races to guess it. Faster means more points.", color: "bg-pink" },
];

export default function Home() {
  return (
    <main className="mx-auto grid w-full max-w-6xl flex-1 content-center gap-10 px-4 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center lg:gap-16">
      <header className="flex flex-col gap-6">
        <div className="flex items-end gap-4">
          <SwarmStar className="size-20 shrink-0 sm:size-28" />
          <span className="mb-2 rounded-pill border-2 border-sky-line px-3 py-1 text-caption uppercase text-on-sky-muted">
            A party game with real drones
          </span>
        </div>
        <DroneLogo />
        <p className="max-w-lg text-body-lg text-on-sky-muted">
          You draw it on your phone. A swarm of drones draws it in the sky. Your friends guess.
        </p>

        <ol className="hidden gap-3 lg:grid">
          {STEPS.map((step, i) => (
            <li
              key={step.n}
              className="flex animate-pop-in items-center gap-4"
              style={{ animationDelay: `${600 + i * 120}ms` }}
            >
              <span
                className={cn(
                  "grid size-12 shrink-0 place-items-center rounded-md border-3 border-ink font-display text-[26px] text-ink shadow-chunky-sm",
                  step.color,
                  i % 2 === 0 ? "-rotate-3" : "rotate-3",
                )}
              >
                {step.n}
              </span>
              <span className="text-body">
                <span className="font-display text-[22px] tracking-[0.02em] text-on-sky">{step.title}. </span>
                <span className="text-on-sky-muted">{step.text}</span>
              </span>
            </li>
          ))}
        </ol>
      </header>

      <div className="flex flex-col gap-6">
        <Panel aria-labelledby="join-title" className="flex animate-pop-in flex-col gap-2 [animation-delay:200ms]">
          <h2 id="join-title" className="font-display text-heading-2">
            Join a game
          </h2>
          <JoinForm />
        </Panel>

        <Panel
          tone="sky"
          aria-labelledby="host-title"
          className="flex animate-pop-in flex-col gap-4 [animation-delay:320ms] sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex flex-col gap-1">
            <h2 id="host-title" className="font-display text-heading-3">
              Got the big screen?
            </h2>
            <p className="text-body text-on-sky-muted">Host on a laptop or projector and pick a swarm.</p>
          </div>
          <Link href="/host" className={cn(buttonClasses({ variant: "cyan" }), "shrink-0")}>
            Host a game
          </Link>
        </Panel>

        <ol className="grid gap-3 lg:hidden">
          {STEPS.map((step) => (
            <li key={step.n} className="flex items-center gap-3">
              <span
                className={cn(
                  "grid size-10 shrink-0 place-items-center rounded-md border-3 border-ink font-display text-[20px] text-ink",
                  step.color,
                )}
              >
                {step.n}
              </span>
              <span className="text-body text-on-sky-muted">
                <span className="font-display tracking-[0.02em] text-on-sky">{step.title}. </span>
                {step.text}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </main>
  );
}
