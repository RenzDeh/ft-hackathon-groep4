"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";
import { Panel } from "@/components/ui/Panel";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { gameSettingsSchema, type GameMode } from "@/lib/types";
import {
  CEILING_MAX,
  CEILING_MIN,
  MIN_DRONES_TO_DRAW,
  droneCols,
  droneRows,
  maxDronesForArea,
  type PlayArea,
} from "./droneCapacity";
import { clampDroneCount, generateGameCode } from "@/lib/game";
import { reserveCount, stageFor } from "@/lib/swarm";
import { loadReuseCode, loadSetup, saveHostGame, saveSetup, type HostSetup as Setup } from "./setupStorage";
import { fetchSwarms, type SwarmList, type SwarmOption } from "./swarmOptions";

const STEPS = ["Your name", "Game mode", "Swarm", "Play area", "Rounds"] as const;
const STEP_COLORS = ["bg-yellow", "bg-pink", "bg-cyan", "bg-lime", "bg-orange"];
const LAST_STEP = STEPS.length - 1;
const DRAW_TIMES = [40, 60, 80, 100, 120, 150, 180];
const CHOOSE_TIME_SECONDS = 15;

const MODES: { id: GameMode; name: string; description: string; color: string; available: boolean }[] = [
  { id: "skribbl", name: "Skribbl", description: "One player draws, the drones form the drawing, everyone else guesses.", color: "bg-yellow", available: true },
  { id: "repeat", name: "Repeat", description: "About 10 drones fly your path over and over.", color: "bg-pink", available: true },
  { id: "live_follow", name: "Live follow", description: "The drones follow your finger, live.", color: "bg-cyan", available: false },
];

function noopSubscribe() {
  return () => {};
}

export function HostSetup() {
  const isClient = useSyncExternalStore(noopSubscribe, () => true, () => false);
  // Next keeps this page alive between visits: a new ?code= (Change game mode from another game) means a fresh form.
  const search = useSyncExternalStore(noopSubscribe, () => window.location.search, () => "");
  if (!isClient) {
    return (
      <p role="status" className="text-body-lg text-on-sky-muted">
        Warming up the drones…
      </p>
    );
  }
  return <SetupForm key={search} initial={loadSetup()} reuseCode={loadReuseCode()} />;
}

function stepError(step: number, setup: Setup, swarm: SwarmOption | null, available: number): string | null {
  switch (step) {
    case 0:
      return setup.hostName.trim().length === 0 ? "Enter your name first." : null;
    case 1:
      return MODES.find((mode) => mode.id === setup.mode)?.available ? null : "Pick a game mode.";
    case 2:
      return swarm ? null : "Pick a swarm.";
    case 3:
      if (setup.area === "indoor" && !(setup.ceilingHeight >= CEILING_MIN && setup.ceilingHeight <= CEILING_MAX)) {
        return `The ceiling must be between ${CEILING_MIN} and ${CEILING_MAX} m.`;
      }
      return available < 1 ? "No drones fit in this space." : null;
    default:
      return null;
  }
}

function SetupForm({ initial, reuseCode }: { initial: Setup; reuseCode: string | null }) {
  const router = useRouter();
  const [setup, setSetup] = useState<Setup>(initial);
  const [step, setStep] = useState(0);
  const [showErrors, setShowErrors] = useState(false);
  const [swarmList, setSwarmList] = useState<SwarmList | null>(null);
  const [creating, setCreating] = useState(false);
  const previousStep = useRef(step);

  // Leaving for the lobby hides this page instead of closing it: coming back, the button works again.
  useLayoutEffect(() => () => setCreating(false), []);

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
  // Only virtual drones draw (the real one is a dry run), and some wait as reserves.
  const available = swarm ? maxDronesForArea(swarm.virtual, setup.area, setup.ceilingHeight) : 0;
  // Repeat and live follow fly at most 10 drones, however many fit.
  const droneCount = clampDroneCount(setup.mode, available, available);
  const errors = STEPS.map((_, i) => stepError(i, setup, swarm, available));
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
      droneCount,
      area: setup.area,
      ceilingHeight: setup.area === "indoor" ? setup.ceilingHeight : null,
      rounds: setup.rounds,
      drawTimeSeconds: setup.drawTimeSeconds,
      chooseTimeSeconds: CHOOSE_TIME_SECONDS,
    });
    const saved: Setup = { ...setup, hostName: setup.hostName.trim(), swarmId: swarm.id };
    // Coming from a game (Change game mode): keep its code so the phones stay in the game.
    const code = reuseCode ?? generateGameCode();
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

  const stepProps = (i: number) => ({
    index: i,
    current: step,
    error: showErrors ? errors[i] : null,
  });

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6 pb-32 lg:pb-0">
      <StepDots step={step} onJump={(i) => (i < step ? goTo(i) : undefined)} />

      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-10">
        <div className="flex flex-col gap-6">
          <Step {...stepProps(0)} title="What's your name?" hint="Players see you as the host in the lobby.">
            <input
              id="host-name"
              value={setup.hostName}
              onChange={(event) => update("hostName", event.target.value.slice(0, 20))}
              placeholder="Type your name"
              autoComplete="nickname"
              enterKeyHint="next"
              maxLength={20}
              aria-label="Your name"
              className="h-tap-lg w-full rounded-md border-3 border-ink bg-paper-sunken px-5 font-display text-heading-3 text-ink placeholder:text-ink-muted/70 focus:bg-paper"
            />
          </Step>

          <Step {...stepProps(1)} title="Pick a game mode" hint="Skribbl and Repeat are ready to play. Live follow is on its way.">
            <div role="radiogroup" aria-label="Game mode" className="grid gap-4 sm:grid-cols-3">
              {MODES.map((mode, i) => (
                <Tile
                  key={mode.id}
                  name="mode"
                  color={mode.color}
                  checked={setup.mode === mode.id}
                  disabled={!mode.available}
                  onSelect={() => update("mode", mode.id)}
                  tilt={i % 2 === 0 ? "-rotate-1" : "rotate-1"}
                >
                  <span className="font-display text-heading-3">{mode.name}</span>
                  <span className="text-body">{mode.description}</span>
                  {!mode.available && (
                    <span className="absolute -top-3 -right-2 rotate-6 rounded-sm border-2 border-ink bg-paper px-2 py-0.5 text-caption uppercase text-ink shadow-chunky-sm">
                      Coming soon
                    </span>
                  )}
                </Tile>
              ))}
            </div>
          </Step>

          <Step {...stepProps(2)} title="Choose your swarm" hint="These are the drones that will draw. Swarms are managed in the admin.">
            {swarmList === null ? (
              <p role="status" className="text-body text-ink-muted">
                Looking for swarms…
              </p>
            ) : (
              <div className="flex flex-col gap-4">
                {swarmList.source === "mock" && (
                  <p className="flex flex-wrap items-center gap-2 text-body text-ink-muted">
                    <StatusBadge tone="warning">Demo data</StatusBadge>
                    No database connection, so you see the demo swarm.
                  </p>
                )}
                <div role="radiogroup" aria-label="Swarm" className="grid gap-4 sm:grid-cols-2">
                  {swarmList.swarms.map((option) => (
                    <Tile
                      key={option.id}
                      name="swarm"
                      color="bg-paper"
                      checked={swarm?.id === option.id}
                      onSelect={() => update("swarmId", option.id)}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-display text-heading-3">{option.name}</span>
                        {option.real > 0 && <StatusBadge tone="live">{option.real} real</StatusBadge>}
                      </span>
                      <SwarmDots real={option.real} total={option.total} />
                      <span className="text-body text-ink-muted">
                        {option.total} drones · {option.real} real, {option.virtual} virtual
                      </span>
                    </Tile>
                  ))}
                </div>
              </div>
            )}
          </Step>

          <Step {...stepProps(3)} title="Where do you play?" hint="More drones make a bigger board, so a more detailed drawing. Indoors, the ceiling limits the board.">
            <div className="flex flex-col gap-6">
              <div role="radiogroup" aria-label="Play area" className="grid grid-cols-2 gap-4">
                {(["indoor", "outdoor"] as PlayArea[]).map((area) => (
                  <Tile
                    key={area}
                    name="area"
                    color={area === "indoor" ? "bg-lime" : "bg-cyan"}
                    checked={setup.area === area}
                    onSelect={() => update("area", area)}
                  >
                    <AreaIcon area={area} />
                    <span className="font-display text-heading-3">{area === "indoor" ? "Indoor" : "Outdoor"}</span>
                    <span className="text-body">{area === "indoor" ? "Classroom, hall, gym" : "Open sky, every drone flies"}</span>
                  </Tile>
                ))}
              </div>

              {setup.area === "indoor" && (
                <div className="grid animate-pop-in items-center gap-5 sm:grid-cols-[minmax(0,1fr)_200px]">
                  <div className="flex flex-col gap-3">
                    <div className="flex items-baseline justify-between gap-4">
                      <label htmlFor="ceiling" className="text-label">
                        Ceiling height
                      </label>
                      <span className="font-display text-heading-2 tabular-nums">{setup.ceilingHeight.toFixed(1)} m</span>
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
                      className="arcade-range"
                    />
                    <div className="flex justify-between text-caption uppercase text-ink-muted" aria-hidden>
                      <span>{CEILING_MIN} m</span>
                      <span>{CEILING_MAX} m</span>
                    </div>
                  </div>
                  <RoomPreview ceiling={setup.ceilingHeight} />
                </div>
              )}

              <DronesAvailable
                swarm={swarm}
                available={droneCount}
                boardSize={stageFor({ area: setup.area, ceilingHeight: setup.ceilingHeight, droneCount, mode: setup.mode }).board.size}
                checkFew={setup.mode === "skribbl"}
              />
            </div>
          </Step>

          <Step {...stepProps(4)} title="How long do you play?" hint="Every round, someone else draws.">
            <div className="flex flex-col gap-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <span id="rounds-label" className="text-label">
                  Rounds
                </span>
                <div className="flex items-center gap-4" role="group" aria-labelledby="rounds-label">
                  <Button
                    aria-label="Fewer rounds"
                    disabled={setup.rounds <= 1}
                    onClick={() => update("rounds", setup.rounds - 1)}
                    className="w-tap-min px-0 text-[28px]"
                  >
                    −
                  </Button>
                  <output
                    key={setup.rounds}
                    aria-live="polite"
                    className="w-14 animate-pop-in text-center font-display text-heading-1 tabular-nums"
                  >
                    {setup.rounds}
                  </output>
                  <Button
                    aria-label="More rounds"
                    disabled={setup.rounds >= 10}
                    onClick={() => update("rounds", setup.rounds + 1)}
                    className="w-tap-min px-0 text-[28px]"
                  >
                    +
                  </Button>
                </div>
              </div>

              <fieldset className="flex flex-col">
                <legend className="mb-3 text-label">Draw time per round</legend>
                <div className="flex flex-wrap gap-3">
                  {DRAW_TIMES.map((seconds) => (
                    <label
                      key={seconds}
                      className={cn(
                        "inline-flex min-h-tap-min cursor-pointer items-center rounded-pill border-3 border-ink px-4 font-display text-[20px] transition-transform duration-100",
                        "has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus",
                        setup.drawTimeSeconds === seconds
                          ? "-translate-y-1 bg-yellow shadow-chunky"
                          : "bg-paper-sunken hover:-translate-y-0.5",
                      )}
                    >
                      <input
                        type="radio"
                        name="draw-time"
                        value={seconds}
                        checked={setup.drawTimeSeconds === seconds}
                        onChange={() => update("drawTimeSeconds", seconds)}
                        className="sr-only"
                      />
                      {seconds}s
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="lg:hidden">
                <Ticket setup={setup} swarm={swarm} available={droneCount} reuseCode={reuseCode} />
              </div>
            </div>
          </Step>
        </div>

        <aside className="hidden flex-col gap-5 lg:sticky lg:top-8 lg:flex">
          <Ticket setup={setup} swarm={swarm} available={droneCount} reuseCode={reuseCode} />
          {showErrors && firstInvalid !== -1 && (
            <p role="alert" className="flex items-center gap-2 text-body text-on-sky">
              <StatusBadge tone="danger">Missing</StatusBadge>
              {errors[firstInvalid]}
            </p>
          )}
          <Button type="submit" variant="primary" size="lg" block disabled={creating}>
            {creating ? "Creating game…" : reuseCode ? "Back to the lobby" : "Create game"}
          </Button>
        </aside>
      </div>

      <nav
        aria-label="Setup steps"
        className="fixed inset-x-0 bottom-0 z-20 flex gap-3 border-t-3 border-ink bg-sky-raised px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden"
      >
        {step === 0 ? (
          <Link href="/" className={cn(buttonClasses({ size: "lg" }), "flex-1 px-0")}>
            Cancel
          </Link>
        ) : (
          <Button size="lg" className="flex-1 px-0" onClick={() => goTo(step - 1)}>
            Back
          </Button>
        )}
        <Button type="submit" variant="primary" size="lg" className="flex-[2]" disabled={creating}>
          {step === LAST_STEP ? (creating ? "Creating…" : reuseCode ? "Back to the lobby" : "Create game") : "Next"}
        </Button>
      </nav>
    </form>
  );
}

function StepDots({ step, onJump }: { step: number; onJump: (i: number) => void }) {
  return (
    <ol className="flex items-center gap-2 lg:hidden" aria-label={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}>
      {STEPS.map((label, i) => (
        <li key={label} className="flex-1">
          <button
            type="button"
            onClick={() => onJump(i)}
            disabled={i >= step}
            aria-label={`${label}${i < step ? ", done" : i === step ? ", current" : ""}`}
            className={cn(
              "block h-3 w-full rounded-pill border-2 border-ink transition-colors duration-300",
              i <= step ? STEP_COLORS[i] : "bg-sky-raised",
              i < step && "cursor-pointer",
            )}
          />
        </li>
      ))}
    </ol>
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
    <Panel
      aria-labelledby={id}
      className={cn(
        index === current ? "flex animate-slide-in lg:animate-none" : "hidden",
        "flex-col gap-5 lg:flex",
        error && "animate-wiggle border-danger",
      )}
    >
      <div className="flex items-start gap-4">
        <span
          aria-hidden
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-md border-3 border-ink font-display text-[22px] shadow-chunky-sm",
            STEP_COLORS[index],
            index % 2 === 0 ? "-rotate-3" : "rotate-3",
          )}
        >
          {index + 1}
        </span>
        <div className="flex flex-col gap-1">
          <h2 id={id} tabIndex={-1} className="font-display text-heading-2 outline-none">
            {title}
          </h2>
          <p className="text-body text-ink-muted">{hint}</p>
        </div>
      </div>
      {children}
      {error && (
        <p role="alert" className="flex items-center gap-2 text-body">
          <StatusBadge tone="danger">Oops</StatusBadge>
          {error}
        </p>
      )}
    </Panel>
  );
}

function Tile({
  name,
  color,
  checked,
  disabled = false,
  onSelect,
  tilt,
  children,
}: {
  name: string;
  color: string;
  checked: boolean;
  disabled?: boolean;
  onSelect: () => void;
  tilt?: string;
  children: ReactNode;
}) {
  return (
    <label
      className={cn(
        "relative flex min-h-tap-lg flex-col gap-2 rounded-lg border-3 border-ink p-4 text-ink transition-[transform,box-shadow] duration-150 ease-out",
        "has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus",
        color,
        checked && !disabled && cn("-translate-y-1 shadow-chunky-lg", tilt),
        !checked && !disabled && "cursor-pointer hover:-translate-y-0.5 hover:shadow-chunky",
        disabled && "cursor-not-allowed opacity-50 grayscale",
      )}
    >
      <input type="radio" name={name} checked={checked} disabled={disabled} onChange={onSelect} className="sr-only" />
      {checked && !disabled && (
        <span className="absolute -top-3 -left-2 animate-pop-in rounded-pill border-2 border-ink bg-ink px-2 py-0.5 text-caption uppercase text-paper">
          Selected
        </span>
      )}
      {children}
    </label>
  );
}

function SwarmDots({ real, total }: { real: number; total: number }) {
  const shown = Math.min(total, 60);
  return (
    <span aria-hidden className="flex flex-wrap gap-1 rounded-md border-2 border-ink bg-canvas p-2">
      {Array.from({ length: shown }, (_, i) => (
        <span
          key={i}
          className={cn("size-2 rounded-pill", i < real ? "animate-twinkle bg-pink" : "bg-cyan")}
          style={i < real ? undefined : { opacity: 0.55 + ((i * 37) % 45) / 100 }}
        />
      ))}
    </span>
  );
}

function AreaIcon({ area }: { area: PlayArea }) {
  return (
    <svg viewBox="0 0 48 40" className="h-10 w-12" aria-hidden>
      {area === "indoor" ? (
        <>
          <path d="M4 20 L24 4 L44 20 V38 H4 Z" className="fill-paper stroke-ink" strokeWidth="3" strokeLinejoin="round" />
          {[14, 24, 34].map((x) => (
            <circle key={x} cx={x} cy="27" r="3" className="fill-ink" />
          ))}
        </>
      ) : (
        <>
          <circle cx="36" cy="10" r="7" className="fill-yellow stroke-ink" strokeWidth="3" />
          {[8, 18, 28, 14, 24].map((x, i) => (
            <circle key={i} cx={x} cy={i < 3 ? 22 : 32} r="3" className="fill-ink" />
          ))}
        </>
      )}
    </svg>
  );
}

function RoomPreview({ ceiling }: { ceiling: number }) {
  const rows = droneRows(ceiling);
  const cols = Math.min(droneCols(), 10);
  const height = 120;
  const ceilingY = height - (ceiling / CEILING_MAX) * (height - 12) - 4;
  const rowGap = (height - 8 - ceilingY - 10) / Math.max(rows, 1);
  return (
    <figure className="flex flex-col items-center gap-2">
      <svg viewBox={`0 0 200 ${height}`} className="w-full max-w-[200px] rounded-md border-3 border-ink bg-canvas" aria-hidden>
        <line x1="0" x2="200" y1={ceilingY} y2={ceilingY} className="stroke-yellow" strokeWidth="4" strokeDasharray="10 6" />
        {Array.from({ length: Math.min(rows, 12) }, (_, r) =>
          Array.from({ length: cols }, (_, c) => (
            <circle
              key={`${r}-${c}`}
              cx={14 + c * 19}
              cy={height - 12 - r * rowGap}
              r="3.5"
              className={cn("animate-pop-in", r % 2 === 0 ? "fill-cyan" : "fill-lime")}
              style={{ animationDelay: `${c * 25}ms`, transformBox: "fill-box", transformOrigin: "center" }}
            />
          )),
        )}
        <line x1="0" x2="200" y1={height - 4} y2={height - 4} className="stroke-sky-line" strokeWidth="4" />
      </svg>
      <figcaption className="text-caption uppercase text-ink-muted">
        {rows} {rows === 1 ? "row" : "rows"} of drones fit
      </figcaption>
    </figure>
  );
}

function DronesAvailable({
  swarm,
  available,
  boardSize,
  checkFew,
}: {
  swarm: SwarmOption | null;
  available: number;
  /** The drawing board in meters: more drones give a bigger board, so more detail. */
  boardSize: number;
  /** Only skribbl draws a whole picture; repeat flies about 10 drones on purpose. */
  checkFew: boolean;
}) {
  if (!swarm) return null;
  const few = checkFew && available < MIN_DRONES_TO_DRAW;
  return (
    <div
      aria-live="polite"
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border-3 border-ink p-4 text-ink",
        few ? "bg-orange" : "bg-lime",
      )}
    >
      <span key={available} className="inline-block animate-pop-in font-display text-display-lg leading-none tabular-nums">
        {available}
      </span>
      <span className="flex flex-col">
        <span className="font-display text-heading-3">drones ready to draw</span>
        <span className="text-body">
          of the {swarm.total} in {swarm.name}
          {available > 0 && ` · ${reserveCount(available)} reserves · board ${boardSize.toFixed(1)} × ${boardSize.toFixed(1)} m`}
        </span>
      </span>
      {few && (
        <p className="flex w-full flex-wrap items-center gap-2 text-body">
          <StatusBadge>Few drones</StatusBadge>
          With fewer than {MIN_DRONES_TO_DRAW} drones, drawings get very simple.
        </p>
      )}
    </div>
  );
}

function Ticket({
  setup,
  swarm,
  available,
  reuseCode,
}: {
  setup: Setup;
  swarm: SwarmOption | null;
  available: number;
  reuseCode: string | null;
}) {
  const rows: [string, string][] = [
    ["Host", setup.hostName.trim() || "—"],
    ["Mode", MODES.find((mode) => mode.id === setup.mode)?.name ?? "—"],
    ["Swarm", swarm?.name ?? "—"],
    ["Play area", setup.area === "indoor" ? `Indoor · ${setup.ceilingHeight.toFixed(1)} m` : "Outdoor"],
    ["Drones", swarm ? `${available} of ${swarm.total}` : "—"],
    ["Rounds", `${setup.rounds} × ${setup.drawTimeSeconds}s`],
  ];
  return (
    <Panel as="div" className="flex rotate-1 flex-col gap-4 bg-yellow">
      <span className="text-caption uppercase">Your game</span>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 border-y-3 border-dashed border-ink py-4 text-body">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt>{label}</dt>
            <dd className="truncate text-right font-display text-[20px] tracking-[0.02em]">{value}</dd>
          </div>
        ))}
      </dl>
      <span className="text-body">
        {reuseCode
          ? `Same game code (${reuseCode}): the players stay in the game.`
          : "You get a fresh game code when you create the game."}
      </span>
    </Panel>
  );
}
