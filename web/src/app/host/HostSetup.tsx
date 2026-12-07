"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { gameSettingsSchema, type GameMode } from "@/lib/types";
import { CEILING_MAX, CEILING_MIN, MIN_DRONES_TO_DRAW, maxDronesForArea, type PlayArea } from "./droneCapacity";
import { generateGameCode } from "./gameCode";
import { loadSetup, saveHostGame, saveSetup, type HostSetup as Setup } from "./setupStorage";
import { fetchSwarms, type SwarmList, type SwarmOption } from "./swarmOptions";

const STEPS = ["Your name", "Game mode", "Swarm", "Play area", "Rounds"] as const;
const LAST_STEP = STEPS.length - 1;
const DRAW_TIMES = [40, 60, 80, 100, 120, 150, 180];
const CHOOSE_TIME_SECONDS = 15;

const MODES: { id: GameMode; name: string; description: string; available: boolean }[] = [
  { id: "skribbl", name: "Skribbl", description: "One player draws, the drones form the drawing, the others guess.", available: true },
  { id: "repeat", name: "Repeat", description: "About 10 drones fly the drawn path over and over.", available: false },
  { id: "live_follow", name: "Live follow", description: "The drones follow your finger live.", available: false },
];

function noopSubscribe() {
  return () => {};
}

export function HostSetup() {
  const isClient = useSyncExternalStore(noopSubscribe, () => true, () => false);
  if (!isClient) {
    return (
      <p role="status" className="text-body text-ink-muted">
        Loading setup…
      </p>
    );
  }
  return <SetupForm initial={loadSetup()} />;
}

function stepErrors(step: number, setup: Setup, swarm: SwarmOption | null, available: number): string | null {
  switch (step) {
    case 0:
      return setup.hostName.trim().length === 0 ? "Enter your name." : null;
    case 1:
      return MODES.find((mode) => mode.id === setup.mode)?.available ? null : "Pick a game mode.";
    case 2:
      return swarm ? null : "Pick a swarm.";
    case 3:
      if (setup.area === "indoor" && !(setup.ceilingHeight >= CEILING_MIN && setup.ceilingHeight <= CEILING_MAX)) {
        return `Enter a ceiling height between ${CEILING_MIN} and ${CEILING_MAX} m.`;
      }
      return available < 1 ? "No drones can fly in this space." : null;
    default:
      return null;
  }
}

function SetupForm({ initial }: { initial: Setup }) {
  const router = useRouter();
  const [setup, setSetup] = useState<Setup>(initial);
  const [step, setStep] = useState(0);
  const [showErrors, setShowErrors] = useState(false);
  const [swarmList, setSwarmList] = useState<SwarmList | null>(null);
  const [creating, setCreating] = useState(false);
  const previousStep = useRef(step);

  useEffect(() => {
    let active = true;
    fetchSwarms().then((list) => {
      if (active) setSwarmList(list);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (previousStep.current !== step) document.getElementById(`step-${step}`)?.focus();
    previousStep.current = step;
  }, [step]);

  const swarm =
    swarmList?.swarms.find((option) => option.id === setup.swarmId) ?? swarmList?.swarms[0] ?? null;
  const available = swarm ? maxDronesForArea(swarm.total, setup.area, setup.ceilingHeight) : 0;
  const errors = STEPS.map((_, i) => stepErrors(i, setup, swarm, available));
  const firstInvalid = errors.findIndex((error) => error !== null);

  function update<K extends keyof Setup>(key: K, value: Setup[K]) {
    setSetup((current) => ({ ...current, [key]: value }));
  }

  function goTo(next: number) {
    setShowErrors(false);
    setStep(Math.max(0, Math.min(LAST_STEP, next)));
  }

  function next() {
    if (errors[step]) {
      setShowErrors(true);
      return;
    }
    goTo(step + 1);
  }

  function create() {
    if (firstInvalid !== -1 || !swarm) {
      setShowErrors(true);
      setStep(firstInvalid === -1 ? 2 : firstInvalid);
      return;
    }
    const settings = gameSettingsSchema.parse({
      mode: setup.mode,
      swarmId: swarm.id,
      droneCount: available,
      rounds: setup.rounds,
      drawTimeSeconds: setup.drawTimeSeconds,
      chooseTimeSeconds: CHOOSE_TIME_SECONDS,
    });
    const saved: Setup = { ...setup, hostName: setup.hostName.trim(), swarmId: swarm.id };
    const code = generateGameCode();
    setCreating(true);
    saveSetup(saved);
    saveHostGame({
      code,
      hostName: saved.hostName,
      area: saved.area,
      ceilingHeight: saved.area === "indoor" ? saved.ceilingHeight : null,
      settings,
    });
    router.push(`/host/${code}`);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const desktop = window.matchMedia("(min-width: 1024px)").matches;
    if (desktop || step === LAST_STEP) create();
    else next();
  }

  const sectionProps = (i: number) => ({
    index: i,
    current: step,
    error: showErrors ? errors[i] : null,
  });

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6 pb-36 lg:pb-0">
      <div className="flex flex-col gap-3 lg:hidden">
        <span className="text-caption uppercase text-ink-muted">
          Step {step + 1} of {STEPS.length} · {STEPS[step]}
        </span>
        <div className="h-2 overflow-hidden rounded-pill bg-surface-sunken" aria-hidden>
          <div
            className="h-full rounded-pill bg-accent transition-[width] duration-240 ease-out motion-reduce:transition-none"
            style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
          />
        </div>
      </div>

      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-6">
          <Step {...sectionProps(0)} title="Your name" hint="Shown in the lobby as the host of the game.">
            <input
              id="host-name"
              value={setup.hostName}
              onChange={(event) => update("hostName", event.target.value.slice(0, 20))}
              placeholder="e.g. Rune"
              autoComplete="nickname"
              enterKeyHint="next"
              maxLength={20}
              aria-label="Your name"
              className="h-tap-lg w-full rounded-sm border border-line-strong bg-surface-sunken px-4 text-heading-3 font-semibold text-ink placeholder:font-normal placeholder:text-ink-muted"
            />
          </Step>

          <Step {...sectionProps(1)} title="Game mode" hint="More modes are coming after the first one works.">
            <div role="radiogroup" aria-label="Game mode" className="grid gap-3 sm:grid-cols-3">
              {MODES.map((mode) => (
                <OptionCard
                  key={mode.id}
                  name="mode"
                  checked={setup.mode === mode.id}
                  disabled={!mode.available}
                  onSelect={() => update("mode", mode.id)}
                  title={mode.name}
                  badge={mode.available ? null : <StatusBadge>Coming soon</StatusBadge>}
                >
                  {mode.description}
                </OptionCard>
              ))}
            </div>
          </Step>

          <Step {...sectionProps(2)} title="Swarm" hint="The drones that will draw. Swarms are managed in the admin.">
            {swarmList === null ? (
              <p role="status" className="text-body text-ink-muted">
                Loading swarms…
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                {swarmList.source === "mock" && (
                  <p className="flex flex-wrap items-center gap-2 text-body text-ink-muted">
                    <StatusBadge tone="warning">Demo data</StatusBadge>
                    Could not reach the database, showing the demo swarm.
                  </p>
                )}
                <div role="radiogroup" aria-label="Swarm" className="grid gap-3 sm:grid-cols-2">
                  {swarmList.swarms.map((option) => (
                    <OptionCard
                      key={option.id}
                      name="swarm"
                      checked={swarm?.id === option.id}
                      onSelect={() => update("swarmId", option.id)}
                      title={option.name}
                      badge={option.real > 0 ? <StatusBadge tone="live">{option.real} real</StatusBadge> : null}
                    >
                      <span className="font-mono">{option.total}</span> drones · {option.real} real,{" "}
                      {option.virtual} virtual
                    </OptionCard>
                  ))}
                </div>
              </div>
            )}
          </Step>

          <Step {...sectionProps(3)} title="Play area" hint="Indoors the ceiling decides how many drones fit above each other.">
            <div className="flex flex-col gap-5">
              <div role="radiogroup" aria-label="Where do you play?" className="grid grid-cols-2 gap-3">
                {(["indoor", "outdoor"] as PlayArea[]).map((area) => (
                  <OptionCard
                    key={area}
                    name="area"
                    checked={setup.area === area}
                    onSelect={() => update("area", area)}
                    title={area === "indoor" ? "Indoor" : "Outdoor"}
                  >
                    {area === "indoor" ? "Classroom, hall, gym" : "No ceiling, all drones fly"}
                  </OptionCard>
                ))}
              </div>

              {setup.area === "indoor" && (
                <div className="flex flex-col gap-3">
                  <div className="flex items-baseline justify-between gap-4">
                    <label htmlFor="ceiling" className="text-label">
                      Ceiling height
                    </label>
                    <span className="font-mono text-heading-3 tabular-nums">{setup.ceilingHeight.toFixed(1)} m</span>
                  </div>
                  <input
                    id="ceiling"
                    type="range"
                    min={CEILING_MIN}
                    max={CEILING_MAX}
                    step={0.1}
                    value={setup.ceilingHeight}
                    onChange={(event) => update("ceilingHeight", Number(event.target.value))}
                    aria-valuetext={`${setup.ceilingHeight.toFixed(1)} meters`}
                    className="h-tap-min w-full cursor-pointer accent-brand"
                  />
                  <div className="flex justify-between font-mono text-code text-ink-muted" aria-hidden>
                    <span>{CEILING_MIN} m</span>
                    <span>{CEILING_MAX} m</span>
                  </div>
                </div>
              )}

              <DronesAvailable swarm={swarm} available={available} />
            </div>
          </Step>

          <Step {...sectionProps(4)} title="Rounds" hint="Every round one player draws.">
            <div className="flex flex-col gap-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <span id="rounds-label" className="text-label">
                  Number of rounds
                </span>
                <div className="flex items-center gap-3" role="group" aria-labelledby="rounds-label">
                  <Button
                    aria-label="Fewer rounds"
                    disabled={setup.rounds <= 1}
                    onClick={() => update("rounds", setup.rounds - 1)}
                    className="w-tap-min px-0 text-heading-3"
                  >
                    −
                  </Button>
                  <output aria-live="polite" className="w-10 text-center font-mono text-heading-2 tabular-nums">
                    {setup.rounds}
                  </output>
                  <Button
                    aria-label="More rounds"
                    disabled={setup.rounds >= 10}
                    onClick={() => update("rounds", setup.rounds + 1)}
                    className="w-tap-min px-0 text-heading-3"
                  >
                    +
                  </Button>
                </div>
              </div>

              <fieldset className="flex flex-col gap-3">
                <legend className="mb-3 text-label">Draw time</legend>
                <div className="flex flex-wrap gap-2">
                  {DRAW_TIMES.map((seconds) => (
                    <label
                      key={seconds}
                      className="inline-flex min-h-tap-min cursor-pointer items-center rounded-pill border border-line-strong bg-surface-sunken px-4 font-mono text-label has-checked:border-brand has-checked:bg-brand-soft has-checked:text-brand-ink has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
                    >
                      <input
                        type="radio"
                        name="draw-time"
                        value={seconds}
                        checked={setup.drawTimeSeconds === seconds}
                        onChange={() => update("drawTimeSeconds", seconds)}
                        className="sr-only"
                      />
                      {seconds} s
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="lg:hidden">
                <Summary setup={setup} swarm={swarm} available={available} />
              </div>
            </div>
          </Step>
        </div>

        <aside className="hidden flex-col gap-4 rounded-lg border border-line bg-surface-raised p-6 shadow-raised lg:sticky lg:top-8 lg:flex">
          <h2 className="font-display text-heading-3">Summary</h2>
          <Summary setup={setup} swarm={swarm} available={available} />
          {showErrors && firstInvalid !== -1 && (
            <p role="alert" className="text-body text-danger">
              {errors[firstInvalid]}
            </p>
          )}
          <Button type="submit" variant="primary" size="lg" block disabled={creating}>
            {creating ? "Creating game…" : "Create game"}
          </Button>
        </aside>
      </div>

      <nav
        aria-label="Setup steps"
        className="fixed inset-x-0 bottom-0 z-10 flex gap-3 border-t border-line bg-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden"
      >
        {step === 0 ? (
          <Link
            href="/"
            className="inline-flex min-h-tap-lg flex-1 items-center justify-center rounded-md border border-line-strong bg-surface-raised text-label"
          >
            Cancel
          </Link>
        ) : (
          <Button size="lg" className="flex-1" onClick={() => goTo(step - 1)}>
            Back
          </Button>
        )}
        <Button type="submit" variant="primary" size="lg" className="flex-[2]" disabled={creating}>
          {step === LAST_STEP ? (creating ? "Creating game…" : "Create game") : "Next"}
        </Button>
      </nav>
    </form>
  );
}

function Step({
  index,
  current,
  title,
  hint,
  error,
  children,
}: {
  index: number;
  current: number;
  title: string;
  hint: string;
  error: string | null;
  children: ReactNode;
}) {
  const id = `step-${index}`;
  return (
    <section
      aria-labelledby={id}
      className={cn(
        index === current ? "flex" : "hidden",
        "flex-col gap-4 rounded-lg border bg-surface-raised p-4 sm:p-6 lg:flex",
        error ? "border-danger" : "border-line",
      )}
    >
      <div className="flex flex-col gap-1">
        <h2 id={id} tabIndex={-1} className="font-display text-heading-3 outline-none">
          <span className="mr-2 font-mono text-ink-muted">{index + 1}</span>
          {title}
        </h2>
        <p className="text-body text-ink-muted">{hint}</p>
      </div>
      {children}
      {error && (
        <p role="alert" className="text-body font-semibold text-danger">
          {error}
        </p>
      )}
    </section>
  );
}

function OptionCard({
  name,
  checked,
  disabled = false,
  onSelect,
  title,
  badge,
  children,
}: {
  name: string;
  checked: boolean;
  disabled?: boolean;
  onSelect: () => void;
  title: string;
  badge?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label
      className={cn(
        "relative flex min-h-tap-lg flex-col gap-2 rounded-md border bg-surface-sunken p-4",
        "has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus",
        checked ? "border-brand bg-brand-soft" : "border-line-strong",
        disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
      )}
    >
      <input
        type="radio"
        name={name}
        checked={checked}
        disabled={disabled}
        onChange={onSelect}
        className="sr-only"
      />
      <span className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-label">
          <span
            aria-hidden
            className={cn(
              "grid size-5 shrink-0 place-items-center rounded-pill border-2",
              checked ? "border-brand-ink" : "border-line-strong",
            )}
          >
            {checked && <span className="size-2.5 rounded-pill bg-brand-ink" />}
          </span>
          {title}
        </span>
        {badge}
      </span>
      <span className="text-body text-ink-muted">{children}</span>
    </label>
  );
}

function DronesAvailable({ swarm, available }: { swarm: SwarmOption | null; available: number }) {
  if (!swarm) return null;
  const few = available < MIN_DRONES_TO_DRAW;
  return (
    <div
      aria-live="polite"
      className={cn(
        "flex flex-col gap-2 rounded-md border p-4",
        few ? "border-warning bg-warning-soft" : "border-line bg-surface-sunken",
      )}
    >
      <p className="text-body">
        You can use <span className="font-mono text-heading-3 tabular-nums">{available}</span> of{" "}
        <span className="font-mono tabular-nums">{swarm.total}</span> drones
      </p>
      {few && (
        <p className="flex flex-wrap items-center gap-2 text-body">
          <StatusBadge tone="warning">Few drones</StatusBadge>
          With fewer than {MIN_DRONES_TO_DRAW} drones, drawings get very simple.
        </p>
      )}
    </div>
  );
}

function Summary({ setup, swarm, available }: { setup: Setup; swarm: SwarmOption | null; available: number }) {
  const rows: [string, string][] = [
    ["Host", setup.hostName.trim() || "—"],
    ["Mode", MODES.find((mode) => mode.id === setup.mode)?.name ?? "—"],
    ["Swarm", swarm?.name ?? "—"],
    ["Play area", setup.area === "indoor" ? `Indoor · ${setup.ceilingHeight.toFixed(1)} m ceiling` : "Outdoor"],
    ["Drones", swarm ? `${available} of ${swarm.total}` : "—"],
    ["Rounds", String(setup.rounds)],
    ["Draw time", `${setup.drawTimeSeconds} s`],
  ];
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-body">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-ink-muted">{label}</dt>
          <dd className="truncate text-right font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
