import { ensureSession, supabase } from "./supabase";
import { DEFAULT_STAGE, distance3, reserveCount, standbyPositions, type Stage } from "./swarm";
import type {
  Drone,
  DroneCommandMessage,
  DroneStatus,
  DroneTelemetryMessage,
  DroneType,
  EmergencyStopMessage,
  Vec3,
} from "./types";

// Same buttons for a virtual and a real drone, so the game and the sim never need to know which one it is.
// Plain objects, no React state: the sim reads them every frame (keeps 50 drones smooth).
export interface SwarmDrone {
  readonly id: string;
  readonly name: string;
  readonly type: DroneType;
  /** Its standby spot on the floor (standbyPositions in swarm.ts). */
  readonly home: Vec3;
  position: Vec3;
  target: Vec3 | null;
  battery: number; // 0..1
  status: DroneStatus;
  led: string | null;
  stopped: boolean; // after an emergency stop: commands are ignored until resetStop()
  goTo(target: Vec3): void;
  land(): void;
  setLed(color: string): void;
  stop(): void;
  resetStop(): void;
  /** Straight onto its standby spot, without flying (a new round starts while it is still on its way home). */
  park(): void;
  tick(dtSec: number): void;
}

// point = the spot on the drawing this drone was holding, so a reserve can take it over.
export type DroneEvent = {
  droneId: string;
  type: "low_battery" | "auto_land";
  message: string;
  point?: Vec3 | null;
};

export const MAX_SPEED = 1; // m/s, indoors; the stage can allow more outdoors (SPEED in swarm.ts)
export const FALL_SPEED = 3; // m/s
export const LOW_BATTERY = 0.2;
export const CRITICAL_BATTERY = 0.05;

// Battery drain per second: a Crazyflie flies about 7 minutes, standing still costs much less.
const DRAIN_FLYING = 1 / 420;
const DRAIN_IDLE = 1 / 3600;
const ARRIVED = 0.01; // m

// The point on the drawing a drone is flying to or hovering at. Null when it is parked or flying home.
export function heldPoint(drone: SwarmDrone): Vec3 | null {
  if (drone.target) return drone.target[1] > ARRIVED ? drone.target : null;
  return drone.status === "flying" && drone.position[1] > ARRIVED ? drone.position : null;
}

export class SimDrone implements SwarmDrone {
  readonly type = "virtual" as const;
  target: Vec3 | null = null;
  battery = 1;
  status: DroneStatus = "standby";
  led: string | null = null;
  stopped = false;
  private landing = false;
  private warned = false;

  public position: Vec3;

  constructor(
    readonly id: string,
    readonly name: string,
    readonly home: Vec3,
    private onEvent?: (event: DroneEvent) => void,
    private maxSpeed = MAX_SPEED,
  ) {
    this.position = home;
  }

  private canFly() {
    return (
      !this.stopped &&
      this.status !== "crashed" &&
      this.status !== "disconnected" &&
      this.battery > CRITICAL_BATTERY
    );
  }

  goTo(target: Vec3) {
    if (!this.canFly()) return;
    this.target = target;
    this.landing = false;
    this.status = "flying";
  }

  land() {
    if (this.status === "crashed" || this.status === "disconnected") return;
    if (this.position[1] <= ARRIVED && this.status !== "flying") return; // already on the floor
    this.target = [this.position[0], 0, this.position[2]];
    this.landing = true;
    this.status = "flying";
  }

  setLed(color: string) {
    this.led = color;
  }

  stop() {
    this.land();
    this.stopped = true;
  }

  resetStop() {
    this.stopped = false;
  }

  // Only a healthy drone that is not landing or stopped: it was on its way home.
  park() {
    if (this.stopped || this.landing || this.status === "crashed" || this.status === "disconnected") return;
    this.position = this.home;
    this.target = null;
    this.status = "standby";
  }

  // Simulated failure: the drone drops straight down and stays there.
  crash() {
    this.status = "crashed";
    this.target = null;
  }

  tick(dtSec: number) {
    if (this.status === "crashed") {
      if (this.position[1] > 0) {
        this.position = [this.position[0], Math.max(0, this.position[1] - FALL_SPEED * dtSec), this.position[2]];
      }
      return;
    }
    if (this.status === "disconnected") return;
    const flying = this.status === "flying";
    this.battery = Math.max(0, this.battery - (flying ? DRAIN_FLYING : DRAIN_IDLE) * dtSec);

    if (!this.warned && this.battery < LOW_BATTERY) {
      this.warned = true;
      this.onEvent?.({ droneId: this.id, type: "low_battery", message: `${this.name} battery low` });
    }
    // Almost empty in the air: land right where it is, and pass on the point it was holding.
    if (flying && !this.landing && this.battery < CRITICAL_BATTERY) {
      const point = heldPoint(this);
      this.land();
      this.onEvent?.({ droneId: this.id, type: "auto_land", message: `${this.name} landing, battery empty`, point });
    }

    if (!this.target || this.status !== "flying") return;
    const delta = this.target.map((t, i) => t - this.position[i]) as Vec3;
    const dist = Math.hypot(...delta);
    const step = this.maxSpeed * dtSec;
    if (dist <= Math.max(step, ARRIVED)) {
      this.position = this.target;
      this.target = null;
      // On the floor = parked: landed after land(), standby after goTo(standby spot).
      if (this.position[1] <= ARRIVED) this.status = this.landing ? "landed" : "standby";
      return;
    }
    this.position = this.position.map((p, i) => p + (delta[i] / dist) * step) as Vec3;
  }
}

// Does nothing itself: commands go to the bridge on swarm:{swarmId}, the state comes back as telemetry.
export class RealDrone implements SwarmDrone {
  readonly type = "real" as const;
  target: Vec3 | null = null;
  battery = 1;
  status: DroneStatus = "disconnected";
  led: string | null = null;
  stopped = false;

  public position: Vec3;

  constructor(
    readonly id: string,
    readonly name: string,
    readonly home: Vec3,
    private swarmId: string,
    private send?: (msg: DroneCommandMessage) => void,
  ) {
    this.position = home;
  }

  private command(command: DroneCommandMessage["command"]) {
    this.send?.({ type: "drone_command", swarmId: this.swarmId, droneId: this.id, command });
  }

  goTo(target: Vec3) {
    if (this.stopped) return;
    this.target = target;
    this.command({ name: "goTo", position: target });
  }

  land() {
    this.target = null;
    this.command({ name: "land" });
  }

  setLed(color: string) {
    this.led = color;
    this.command({ name: "setLed", color });
  }

  // The bridge lands it on the emergency_stop message itself; here we only block new commands.
  stop() {
    this.target = null;
    this.stopped = true;
  }

  resetStop() {
    this.stopped = false;
  }

  // Dry run: the real drone never left its spot.
  park() {}

  tick() {}

  applyTelemetry(msg: DroneTelemetryMessage) {
    // Dry run: the drone stays on the ground and the bridge does not know its spot in the sim
    // (it sends [0, 0, 0]), so the drone keeps its standby spot unless it really flies.
    if (msg.status === "flying") this.position = msg.position;
    this.status = msg.status;
    // The bridge may send volts (Crazyflie: 3.0 V empty, 4.2 V full) instead of 0..1.
    this.battery = msg.battery > 1 ? Math.min(1, Math.max(0, (msg.battery - 3.0) / 1.2)) : msg.battery;
  }
}

// Turns database rows (or mockDrones) into drones: real -> RealDrone, virtual -> SimDrone.
// Every drone starts on its standby spot of the stage (swarm.ts) and flies at the stage's speed.
export function createSwarm(
  rows: Drone[],
  options: { send?: (msg: DroneCommandMessage) => void; onEvent?: (event: DroneEvent) => void; stage?: Stage } = {},
): SwarmDrone[] {
  const stage = options.stage ?? DEFAULT_STAGE;
  const homes = standbyPositions(rows.length, stage);
  return rows.map((row, i) =>
    row.type === "real"
      ? new RealDrone(row.id, row.name, homes[i], row.swarm_id, options.send)
      : new SimDrone(row.id, row.name, homes[i], options.onEvent, stage.maxSpeed),
  );
}

// The drones a game uses: every real drone (it only connects, dry run), the drawing drones and their reserves.
// The rest of the swarm stays out of the game, so the sim shows exactly what the host set up.
export function gameDrones(rows: Drone[], droneCount: number): Drone[] {
  const virtual = droneCount + reserveCount(droneCount);
  let taken = 0;
  return rows.filter((row) => row.type === "real" || taken++ < virtual);
}

// ---- Safety: crash, reserve drone, emergency stop, battery check ----

// A row for drone_logs (id and created_at come from the database).
export type DroneLogInput = {
  swarm_id: string;
  drone_id: string | null;
  level: "info" | "warn" | "error";
  type: string;
  message: string;
  data?: Record<string, unknown>;
};

// swarmId for the logs and the emergency_stop message; send and log come from the host,
// so this file does not open its own Realtime channel.
export type SafetyContext = {
  swarmId: string;
  send?: (msg: EmergencyStopMessage) => void;
  log?: (entry: DroneLogInput) => void;
};

// Default log target: the drone_logs table, which the operator tab shows live.
// Only a signed-in host of a game on this swarm, or the admin, may insert (supabase/migrations/0004_lockdown.sql).
export function writeDroneLog(entry: DroneLogInput) {
  ensureSession()
    .then(() => supabase().from("drone_logs").insert(entry))
    .then(
      ({ error }) => {
        if (error) console.warn("drone_logs insert failed", error.message);
      },
      (error: unknown) => console.warn("drone_logs insert failed: no Supabase session", error),
    );
}

// Free = parked, healthy and enough battery to fly a round.
function isFree(drone: SwarmDrone) {
  return drone.status === "standby" && !drone.target && !drone.stopped && drone.battery >= LOW_BATTERY;
}

// The nearest free standby drone flies to the point the failed drone left behind.
export function handleFailure(
  swarm: SwarmDrone[],
  failedId: string,
  point: Vec3 | null,
  ctx: SafetyContext,
  reason: "crash" | "low_battery" = "crash",
): SwarmDrone | null {
  const failed = swarm.find((d) => d.id === failedId);
  if (!failed || !point) return null; // it was not holding a point: nothing to fill

  const reserve = swarm
    .filter((d) => d.id !== failedId && isFree(d))
    .sort((a, b) => distance3(a.position, point) - distance3(b.position, point))[0];

  if (!reserve) {
    ctx.log?.({
      swarm_id: ctx.swarmId,
      drone_id: failed.id,
      level: "warn",
      type: reason,
      message: `${failed.name} is out (${reason}), no free drone to take over`,
      data: { point },
    });
    return null;
  }

  if (failed.led) reserve.setLed(failed.led);
  reserve.goTo(point);
  ctx.log?.({
    swarm_id: ctx.swarmId,
    drone_id: reserve.id,
    level: "info",
    type: "takeover",
    message: `${reserve.name} takes over from ${failed.name} (${reason})`,
    data: { from: failed.id, reason, point },
  });
  return reserve;
}

// Crash button in the operator tab: the drone falls, the nearest free drone fills the gap.
export function simulateCrash(swarm: SwarmDrone[], droneId: string, ctx: SafetyContext): SwarmDrone | null {
  const drone = swarm.find((d) => d.id === droneId);
  if (!(drone instanceof SimDrone) || drone.status === "crashed") return null;
  const point = heldPoint(drone);
  drone.crash();
  ctx.log?.({
    swarm_id: ctx.swarmId,
    drone_id: drone.id,
    level: "error",
    type: "crash",
    message: `${drone.name} crashed`,
    data: { pos: drone.position },
  });
  return handleFailure(swarm, drone.id, point, ctx, "crash");
}

// Hook for createSwarm's onEvent: warns on low battery, replaces a drone that lands on an empty battery.
export function handleDroneEvent(swarm: SwarmDrone[], event: DroneEvent, ctx: SafetyContext) {
  if (event.type === "low_battery") {
    ctx.log?.({ swarm_id: ctx.swarmId, drone_id: event.droneId, level: "warn", type: "low_battery", message: event.message });
    return;
  }
  handleFailure(swarm, event.droneId, event.point ?? null, ctx, "low_battery");
}

// Every drone lands where it is and ignores new commands until resetEmergency.
// The emergency_stop message also stops the bridge and ends the round in game.ts.
export function emergencyStop(swarm: SwarmDrone[], ctx: SafetyContext, reason = "Emergency stop pressed") {
  for (const drone of swarm) drone.stop();
  ctx.send?.({ type: "emergency_stop", swarmId: ctx.swarmId, reason });
  ctx.log?.({ swarm_id: ctx.swarmId, drone_id: null, level: "error", type: "emergency_stop", message: reason });
}

export function resetEmergency(swarm: SwarmDrone[]) {
  for (const drone of swarm) drone.resetStop();
}

// Before a round: are there enough healthy drones with enough battery?
export function batteryCheck(swarm: SwarmDrone[], needed: number) {
  const ready = swarm.filter(
    (d) => !d.stopped && d.battery >= LOW_BATTERY && (d.status === "standby" || d.status === "landed"),
  );
  const low = swarm.filter((d) => d.status !== "crashed" && d.battery < LOW_BATTERY).map((d) => d.name);
  return { ok: ready.length >= needed, ready: ready.length, needed, low };
}
