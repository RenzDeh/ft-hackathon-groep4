import { CRITICAL_BATTERY, LOW_BATTERY, type SwarmDrone } from "@/lib/drone";
import { resample, totalLength } from "@/lib/resample";
import {
  assignGreedy,
  canvasScale,
  canvasToRoom,
  clampToRoom,
  conflictFreeIndices,
  launchSchedule,
  minSpacing,
  standbyPositions,
  type DroneAt,
} from "@/lib/swarm";
import type { DroneCommandMessage, Stroke, Vec3 } from "@/lib/types";

/*
 * The flight plan of the sim: turns a drawing into drone commands (the same
 * goTo, land and setLed a real drone gets) and gives them out on a timeline,
 * one drone after the other. Plain objects, no React: the sim calls update()
 * every frame.
 */

export type DroneCommand = DroneCommandMessage["command"];

/** What happens during a flight, for the labels in the sim and the operator log. */
export type FlightEvent = {
  type: "crash" | "dropout" | "takeover" | "no_reserve";
  level: "info" | "warn" | "error";
  droneId: string;
  message: string;
};

/** A drone that is shown with a label: the real one, a crashed one, or a reserve that took over a point. */
export type DroneMark = "live" | "crashed" | "reserve";

type TimedCommand = { at: number; droneId: string; command: DroneCommand };
type DrawingPoint = { target: Vec3; color: string; launchAt: number };

/** Time between two drones leaving, in ms: one by one, as in the game flow. */
export const LAUNCH_DELAY_MS = 200;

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
function lostReason(drone: SwarmDrone): string | null {
  if (drone.status === "crashed") return "crashed";
  if (drone.status === "disconnected") return "lost its connection";
  if (drone.status === "landed") return "landed";
  if (drone.battery < CRITICAL_BATTERY) return "is landing, battery empty";
  return null;
}

export type FlightListener = {
  onEvent?: (event: FlightEvent) => void;
  /** marks() changed: a crash, a takeover, the end of a round. */
  onMarksChange?: () => void;
};

const at = (drone: SwarmDrone): DroneAt => ({ id: drone.id, position: drone.position });

/**
 * Flies drawings with a swarm. The real drone stays on standby: it only
 * connects (dry run), so only virtual drones get a point.
 */
export class FlightController {
  private readonly byId: Map<string, SwarmDrone>;
  private readonly home: Map<string, Vec3>;
  /** Each drone with a point in the drawing, launched or still waiting for its turn. */
  private readonly points = new Map<string, DrawingPoint>();
  private readonly reserves = new Set<string>();
  private queue: TimedCommand[] = [];

  private readonly listeners = new Set<FlightListener>();

  constructor(
    private readonly swarm: SwarmDrone[],
    /** The eight LED colours (`stroke-*` tokens). */
    private readonly ledPalette: string[],
    private readonly delayMs = LAUNCH_DELAY_MS,
  ) {
    this.byId = new Map(swarm.map((d) => [d.id, d]));
    // The same standby spots as createSwarm in lib/drone.ts.
    const homes = standbyPositions(swarm.length);
    this.home = new Map(swarm.map((d, i) => [d.id, homes[i]]));
  }

  /**
   * Flies a drawing: the drones are spread evenly over the lines and leave
   * one by one, the longest flight first. Called again with more lines, the
   * drones in the air move to their new point and the new ones join.
   */
  fly(strokes: Stroke[], now: number) {
    if (strokes.length === 0) return this.standby(now);

    const pilots = this.swarm.filter((d) => canFly(d) && (d.status === "standby" || this.points.has(d.id)));
    const count = Math.min(pilots.length, Math.floor((totalLength(strokes) * canvasScale()) / minSpacing()));
    const sampled = resample(strokes, count);
    const positions = sampled.map((p) => clampToRoom(canvasToRoom(p)));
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
    for (const flight of launchSchedule(waiting, pilots.map(at), this.delayMs)) {
      const color = colorOf.get(flight.droneId)!;
      const launchAt = now + flight.startAt;
      this.points.set(flight.droneId, { target: flight.target, color, launchAt });
      this.push(launchAt, flight.droneId, { name: "setLed", color });
      this.push(launchAt, flight.droneId, { name: "goTo", position: flight.target });
    }

    // Drones in the air without a point in the new plan go back home.
    const leaving = [...before].filter(([id, point]) => point.launchAt <= now && !this.points.has(id));
    this.sendHome(leaving, now);
  }

  /** End of the round: every drone in the drawing flies back to its standby spot, last out first in. */
  standby(now: number) {
    const leaving = [...this.points].filter(([, point]) => point.launchAt <= now);
    this.queue = this.queue.filter((c) => !this.points.has(c.droneId));
    this.points.clear();
    this.reserves.clear();
    this.sendHome(leaving, now);
    this.onMarksChange();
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

    for (const [id, point] of this.points) {
      if (point.launchAt > now) continue;
      const drone = this.byId.get(id)!;
      const reason = lostReason(drone);
      if (reason) this.takeOver(drone, point, reason, now);
    }
  }

  /** Listen to events and label changes; returns the function to stop. */
  subscribe(listener: FlightListener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private onEvent(event: FlightEvent) {
    for (const listener of this.listeners) listener.onEvent?.(event);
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

  private takeOver(lost: SwarmDrone, point: DrawingPoint, reason: string, now: number) {
    this.points.delete(lost.id);
    this.reserves.delete(lost.id);
    this.onEvent({
      type: lost.status === "crashed" ? "crash" : "dropout",
      level: lost.status === "crashed" ? "error" : "warn",
      droneId: lost.id,
      message: `${lost.name} ${reason}`,
    });

    // The nearest drone that waits on standby flies to the point.
    const free = this.swarm.filter((d) => canFly(d) && d.status === "standby" && !this.points.has(d.id));
    const [pick] = assignGreedy(free.map(at), [point.target]);
    this.onMarksChange();
    if (!pick) {
      this.onEvent({
        type: "no_reserve",
        level: "warn",
        droneId: lost.id,
        message: `No reserve drone left for the point of ${lost.name}`,
      });
      return;
    }
    const reserve = this.byId.get(pick.droneId)!;
    this.points.set(reserve.id, { ...point, launchAt: now });
    this.reserves.add(reserve.id);
    applyCommand(reserve, { name: "setLed", color: point.color });
    applyCommand(reserve, { name: "goTo", position: point.target });
    this.onEvent({
      type: "takeover",
      level: "info",
      droneId: reserve.id,
      message: `${reserve.name} takes over the point of ${lost.name}`,
    });
    this.onMarksChange();
  }

  private sendHome(leaving: [string, DrawingPoint][], now: number) {
    leaving
      .sort(([, a], [, b]) => b.launchAt - a.launchAt)
      .forEach(([id], i) => {
        const home = this.home.get(id);
        if (home) this.push(now + i * this.delayMs, id, { name: "goTo", position: home });
      });
  }

  private push(time: number, droneId: string, command: DroneCommand) {
    this.queue.push({ at: time, droneId, command });
    this.queue.sort((a, b) => a.at - b.at);
  }
}

/**
 * For the demo: one drone that holds a point in the air crashes. Picks a
 * random virtual drone in flight; returns it, or null when none is flying.
 */
export function crashRandomDrone(swarm: SwarmDrone[], random = Math.random): SwarmDrone | null {
  const flying = swarm.filter((d) => d.type === "virtual" && d.status === "flying" && d.position[1] > 0.5);
  if (flying.length === 0) return null;
  const drone = flying[Math.floor(random() * flying.length)];
  drone.status = "crashed";
  drone.target = null;
  return drone;
}
