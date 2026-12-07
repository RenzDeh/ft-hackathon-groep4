import {
  CRITICAL_BATTERY,
  handleFailure,
  heldPoint,
  LOW_BATTERY,
  simulateCrash,
  type DroneLogInput,
  type SafetyContext,
  type SwarmDrone,
} from "@/lib/drone";
import { resample } from "@/lib/resample";
import {
  assignGreedy,
  canvasToRoom,
  conflictFreeIndices,
  DEFAULT_STAGE,
  dronesForLine,
  launchDelay,
  launchSchedule,
  type DroneAt,
  type Stage,
} from "@/lib/swarm";
import type { DroneCommandMessage, Stroke, Vec3 } from "@/lib/types";

/*
 * The flight plan of the sim: turns a drawing into drone commands (the same
 * goTo, land and setLed a real drone gets) and gives them out on a timeline,
 * one drone after the other. Plain objects, no React: the sim calls update()
 * every frame. Crash, reserve drone and logging come from the safety code in
 * lib/drone.ts (Renz); this file keeps track of which drone holds which point.
 */

export type DroneCommand = DroneCommandMessage["command"];

/** A drone that is shown with a label: the real one, a crashed one, or a reserve that took over a point. */
export type DroneMark = "live" | "crashed" | "reserve";

type TimedCommand = { at: number; droneId: string; command: DroneCommand };
type DrawingPoint = { target: Vec3; color: string; launchAt: number };


/** Runs a drone command on a drone: a virtual drone flies it, a real one sends it to the bridge (dry run). */
export function applyCommand(drone: SwarmDrone, command: DroneCommand) {
  if (command.name === "goTo") drone.goTo(command.position);
  else if (command.name === "land") drone.land();
  else drone.setLed(command.color);
}

function hexToRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * The LED colour for a line: the nearest of the eight `stroke-*` tokens. The
 * phone may draw with slightly different values (the Arcade palette), a drone
 * only shows the LED colours of the design system.
 */
export function nearestLedColor(hex: string, palette: string[]): string {
  if (palette.length === 0) return hex;
  const [r, g, b] = hexToRgb(hex);
  let best = palette[0];
  let bestDistance = Infinity;
  for (const color of palette) {
    const [pr, pg, pb] = hexToRgb(color);
    const distance = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2;
    if (distance < bestDistance) {
      best = color;
      bestDistance = distance;
    }
  }
  return best;
}

/** A virtual drone that is not busy and has battery enough for a whole round. */
function canFly(drone: SwarmDrone) {
  return (
    drone.type === "virtual" &&
    (drone.status === "standby" || drone.status === "flying") &&
    drone.battery > LOW_BATTERY
  );
}

/** A drone that can no longer hold its point: crashed, gone, landed or landing with an empty battery. */
function isLost(drone: SwarmDrone) {
  return (
    drone.status === "crashed" ||
    drone.status === "disconnected" ||
    drone.status === "landed" ||
    drone.battery < CRITICAL_BATTERY
  );
}

const samePoint = (a: Vec3 | null, b: Vec3) => a !== null && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.01;

export type FlightListener = {
  /** A row for drone_logs: crash, takeover, low battery (from lib/drone.ts). */
  onLog?: (entry: DroneLogInput) => void;
  /** marks() changed: a crash, a takeover, the end of a round. */
  onMarksChange?: () => void;
};

const at = (drone: SwarmDrone): DroneAt => ({ id: drone.id, position: drone.position });

/**
 * Flies drawings with a swarm on a stage (lib/swarm.ts): at most
 * `stage.droneCount` drones draw, on the stage's board, so the drawing in the
 * sim is exactly what the ink on the phone allowed. The real drone stays on
 * standby: it only connects (dry run), so only virtual drones get a point.
 */
export class FlightController {
  private readonly byId: Map<string, SwarmDrone>;
  /** Each drone with a point in the drawing, launched or still waiting for its turn. */
  private readonly points = new Map<string, DrawingPoint>();
  private readonly reserves = new Set<string>();
  private queue: TimedCommand[] = [];

  private readonly listeners = new Set<FlightListener>();

  constructor(
    private readonly swarm: SwarmDrone[],
    /** The eight LED colours (`stroke-*` tokens). */
    private readonly ledPalette: string[],
    private readonly swarmId: string,
    private readonly stage: Stage = DEFAULT_STAGE,
  ) {
    this.byId = new Map(swarm.map((d) => [d.id, d]));
  }

  /**
   * Flies a drawing: the drones are spread evenly over the lines and leave
   * one by one, the longest flight first (a big swarm leaves faster, so the
   * drawing builds in a few seconds). Called again with more lines, the
   * drones in the air move to their new point and the new ones join.
   */
  fly(strokes: Stroke[], now: number) {
    if (strokes.length === 0) return this.standby(now);

    const pilots = this.swarm.filter((d) => canFly(d) && (d.status === "standby" || this.points.has(d.id)));
    // One drone per minSpacing of line, never more than the game's drones: full ink = stage.droneCount drones.
    const count = dronesForLine(strokes, Math.min(pilots.length, this.stage.droneCount), this.stage);
    const sampled = resample(strokes, count);
    const positions = sampled.map((p) => canvasToRoom(p, this.stage));
    const keep = conflictFreeIndices(positions);
    const assignments = assignGreedy(
      pilots.map(at),
      keep.map((i) => positions[i]),
    );
    const colors = keep.map((i) => nearestLedColor(sampled[i].color, this.ledPalette));
    const colorOf = new Map(assignments.map((a, i) => [a.droneId, colors[i]]));

    // Launches that did not happen yet are planned again; drones on their way home keep going.
    const before = new Map(this.points);
    this.queue = this.queue.filter((c) => !before.has(c.droneId));
    this.points.clear();

    const launched = (id: string) => (before.get(id)?.launchAt ?? Infinity) <= now;
    const waiting = assignments.filter((a) => !launched(a.droneId));
    for (const a of assignments.filter((a) => launched(a.droneId))) {
      const color = colorOf.get(a.droneId)!;
      this.points.set(a.droneId, { target: a.target, color, launchAt: before.get(a.droneId)!.launchAt });
      this.push(now, a.droneId, { name: "setLed", color });
      this.push(now, a.droneId, { name: "goTo", position: a.target });
    }
    for (const flight of launchSchedule(waiting, pilots.map(at), launchDelay(assignments.length))) {
      const color = colorOf.get(flight.droneId)!;
      const launchAt = now + flight.startAt;
      this.points.set(flight.droneId, { target: flight.target, color, launchAt });
      this.push(launchAt, flight.droneId, { name: "setLed", color });
      this.push(launchAt, flight.droneId, { name: "goTo", position: flight.target });
    }

    // Drones in the air without a point in the new plan go back home.
    const leaving = [...before].filter(([id, point]) => point.launchAt <= now && !this.points.has(id));
    this.sendHome(leaving, now);
    this.sortQueue();
  }

  /** End of the round: every drone in the drawing flies straight back to its standby spot, all at once. */
  standby(now: number) {
    const leaving = [...this.points].filter(([, point]) => point.launchAt <= now);
    this.queue = this.queue.filter((c) => !this.points.has(c.droneId));
    this.points.clear();
    this.reserves.clear();
    this.sendHome(leaving, now);
    this.sortQueue();
    this.onMarksChange();
  }

  /**
   * A new turn starts: drones still on their way home are on their standby spot at once, so the next drawing
   * starts with the whole swarm ready. A drone that holds a point, lands or is stopped keeps going.
   */
  newTurn() {
    this.queue = this.queue.filter((c) => this.points.has(c.droneId));
    for (const drone of this.swarm) {
      if (!this.points.has(drone.id) && drone.status === "flying") drone.park();
    }
  }

  /** Gives out the commands whose time has come, and lets a reserve take over a point that lost its drone. */
  update(now: number) {
    let due = 0;
    while (due < this.queue.length && this.queue[due].at <= now) {
      const { droneId, command } = this.queue[due++];
      const drone = this.byId.get(droneId);
      if (drone) applyCommand(drone, command);
    }
    if (due > 0) this.queue = this.queue.slice(due);

    // Emergency stop (lib/drone.ts): every drone lands, so the drawing is over. No reserves.
    if (this.points.size > 0 && this.swarm.some((d) => d.stopped)) {
      this.queue = [];
      this.points.clear();
      this.reserves.clear();
      this.onMarksChange();
      return;
    }

    for (const [id, point] of this.points) {
      if (point.launchAt > now) continue;
      const drone = this.byId.get(id)!;
      if (isLost(drone)) this.takeOver(drone, point, now);
    }
  }

  /** Listen to events and label changes; returns the function to stop. */
  subscribe(listener: FlightListener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private context(): SafetyContext {
    return {
      swarmId: this.swarmId,
      log: (entry) => {
        for (const listener of this.listeners) listener.onLog?.(entry);
      },
    };
  }

  private onMarksChange() {
    for (const listener of this.listeners) listener.onMarksChange?.();
  }

  /** The drones with a label, in a fixed order: real, crashed, reserve. */
  marks(): { id: string; mark: DroneMark }[] {
    return [
      ...this.swarm.filter((d) => d.type === "real").map((d) => ({ id: d.id, mark: "live" as const })),
      ...this.swarm
        .filter((d) => d.type === "virtual" && d.status === "crashed")
        .map((d) => ({ id: d.id, mark: "crashed" as const })),
      ...[...this.reserves]
        .filter((id) => this.byId.get(id)?.status !== "crashed")
        .map((id) => ({ id, mark: "reserve" as const })),
    ];
  }

  /**
   * A drone lost its point. When simulateCrash or handleDroneEvent (lib/drone.ts)
   * already sent a reserve, that drone keeps the point; otherwise handleFailure
   * sends the nearest free drone now.
   */
  private takeOver(lost: SwarmDrone, point: DrawingPoint, now: number) {
    this.points.delete(lost.id);
    this.reserves.delete(lost.id);
    const waiting = (d: SwarmDrone) => (this.points.get(d.id)?.launchAt ?? -Infinity) > now;
    const reserve =
      this.swarm.find(
        (d) => d.id !== lost.id && d.status === "flying" && (!this.points.has(d.id) || waiting(d)) && samePoint(d.target, point.target),
      ) ??
      handleFailure(this.swarm, lost.id, point.target, this.context(), lost.status === "crashed" ? "crash" : "low_battery");

    if (reserve) {
      this.handOverLaunch(reserve.id, now);
      this.points.set(reserve.id, { ...point, launchAt: now });
      this.reserves.add(reserve.id);
    }
    this.onMarksChange();
  }

  /**
   * The reserve may be a drone that was still waiting for its own launch:
   * that launch goes to another free drone on standby, at the same time.
   */
  private handOverLaunch(droneId: string, now: number) {
    const pending = this.points.get(droneId);
    if (!pending || pending.launchAt <= now) return;
    this.queue = this.queue.filter((c) => c.droneId !== droneId);
    this.points.delete(droneId);
    const free = this.swarm.filter(
      (d) => d.id !== droneId && canFly(d) && d.status === "standby" && !d.target && !this.points.has(d.id),
    );
    const [pick] = assignGreedy(free.map(at), [pending.target]);
    if (!pick) return;
    this.points.set(pick.droneId, pending);
    this.push(pending.launchAt, pick.droneId, { name: "setLed", color: pending.color });
    this.push(pending.launchAt, pick.droneId, { name: "goTo", position: pending.target });
    this.sortQueue();
  }

  /** Back to the standby spot each drone got from createSwarm, all at the same time. */
  private sendHome(leaving: [string, DrawingPoint][], now: number) {
    for (const [id] of leaving) {
      const drone = this.byId.get(id);
      if (drone) this.push(now, id, { name: "goTo", position: drone.home });
    }
  }

  /** Adds a command; call sortQueue() once after a batch (a big swarm pushes hundreds at once). */
  private push(time: number, droneId: string, command: DroneCommand) {
    this.queue.push({ at: time, droneId, command });
  }

  /** Stable: commands at the same time keep their order (setLed before goTo). */
  private sortQueue() {
    this.queue.sort((a, b) => a.at - b.at);
  }
}

/**
 * For the demo: a random virtual drone that holds a point in the air crashes,
 * with simulateCrash from lib/drone.ts (it falls and a reserve takes over).
 * Returns it, or null when no drone holds a point yet.
 */
export function crashRandomDrone(
  swarm: SwarmDrone[],
  ctx: SafetyContext,
  random = Math.random,
): SwarmDrone | null {
  const holding = swarm.filter((d) => d.type === "virtual" && d.status === "flying" && heldPoint(d) !== null);
  if (holding.length === 0) return null;
  const drone = holding[Math.floor(random() * holding.length)];
  simulateCrash(swarm, drone.id, ctx);
  return drone;
}
