import { Button } from "@/components/ui/Button";
import { PlayerChip } from "@/components/ui/PlayerChip";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TimerDemo } from "./TimerDemo";

const strokeColors = [
  "bg-stroke-white",
  "bg-stroke-lime",
  "bg-stroke-cyan",
  "bg-stroke-yellow",
  "bg-stroke-orange",
  "bg-stroke-pink",
  "bg-stroke-violet",
  "bg-stroke-red",
];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-10 p-4 sm:p-12">
      <header className="flex flex-col gap-2">
        <span className="text-caption uppercase text-ink-muted">Design system preview</span>
        <h1 className="font-display text-heading-1 sm:text-display-lg">Drone Draw</h1>
        <p className="text-body text-ink-muted sm:text-body-lg">
          Draw on your phone. A drone swarm draws it in the sky.
        </p>
      </header>

      <section className="flex flex-col gap-4">
        <h2 className="font-display text-heading-3">Buttons</h2>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary">Start game</Button>
          <Button>Settings</Button>
          <Button variant="ghost">Cancel</Button>
          <Button variant="danger">Delete swarm</Button>
          <Button variant="primary" disabled>
            Waiting for players
          </Button>
        </div>
        <Button variant="primary" size="lg" block className="sm:max-w-sm">
          Guess
        </Button>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-display text-heading-3">Status</h2>
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge tone="success">Connected</StatusBadge>
          <StatusBadge tone="warning">Battery 18%</StatusBadge>
          <StatusBadge tone="danger">Crashed</StatusBadge>
          <StatusBadge>Standby</StatusBadge>
          <StatusBadge tone="live">LIVE</StatusBadge>
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-display text-heading-3">Players</h2>
        <div className="flex flex-wrap items-center gap-3">
          <PlayerChip name="Rune" />
          <PlayerChip name="Lars" state="drawing" />
          <PlayerChip name="Abdullah" state="guessed" />
          <PlayerChip name="Renz" meta="240" />
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-display text-heading-3">Timer</h2>
        <TimerDemo />
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-display text-heading-3">Game code and canvas colours</h2>
        <div className="flex flex-wrap items-center gap-6">
          <div className="flex flex-col items-center gap-2 rounded-lg border border-line bg-surface-raised px-12 py-6">
            <span className="text-caption uppercase text-ink-muted">Game code</span>
            <span className="font-mono text-heading-1 font-semibold tracking-[0.08em] sm:text-code-xl">DRAW4</span>
          </div>
          <div className="flex flex-wrap gap-2 rounded-pill bg-canvas p-2 shadow-raised">
            {strokeColors.map((color) => (
              <span key={color} className={`size-tap-min rounded-pill border-2 border-line-strong ${color}`} />
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
