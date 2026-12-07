import { standbyPositions } from "./swarm";
import type {
  Drone,
  DroneCommandMessage,
  DroneStatus,
  DroneTelemetryMessage,
  DroneType,
  Vec3,
} from "./types";

// Same buttons for a virtual and a real drone, so the game and the sim never need to know which one it is.
// Plain objects, no React state: the sim reads them every frame (keeps 50 drones smooth).
export interface SwarmDrone {
  readonly id: string;
  readonly name: string;
  readonly type: DroneType;
  position: Vec3;
  target: Vec3 | null;
  battery: number; // 0..1
  status: DroneStatus;
  led: string | null;
  goTo(target: Vec3): void;
  land(): void;
  setLed(color: string): void;
  tick(dtSec: number): void;
}

export type DroneEvent = { droneId: string; type: "low_battery" | "auto_land"; message: string };

export const MAX_SPEED = 1; // m/s
export const LOW_BATTERY = 0.2;
export const CRITICAL_BATTERY = 0.05;

// Battery drain per second: a Crazyflie flies about 7 minutes, standing still costs much less.
const DRAIN_FLYING = 1 / 420;
const DRAIN_IDLE = 1 / 3600;
const ARRIVED = 0.01; // m

export class SimDrone implements SwarmDrone {
  readonly type = "virtual" as const;
  target: Vec3 | null = null;
  battery = 1;
  status: DroneStatus = "standby";
  led: string | null = null;
  private landing = false;
  private warned = false;

  constructor(
    readonly id: string,
    readonly name: string,
    public position: Vec3,
    private onEvent?: (event: DroneEvent) => void,
  ) {}

  private canFly() {
    return this.status !== "crashed" && this.status !== "disconnected" && this.battery > CRITICAL_BATTERY;
  }

  goTo(target: Vec3) {
    if (!this.canFly()) return;
    this.target = target;
    this.landing = false;
    this.status = "flying";
  }

  land() {
    if (this.status === "crashed" || this.status === "disconnected") return;
    this.target = [this.position[0], 0, this.position[2]];
    this.landing = true;
    this.status = "flying";
  }

  setLed(color: string) {
    this.led = color;
  }

  tick(dtSec: number) {
    if (this.status === "crashed" || this.status === "disconnected") return;
    const flying = this.status === "flying";
    this.battery = Math.max(0, this.battery - (flying ? DRAIN_FLYING : DRAIN_IDLE) * dtSec);

    if (!this.warned && this.battery < LOW_BATTERY) {
      this.warned = true;
      this.onEvent?.({ droneId: this.id, type: "low_battery", message: `${this.name} battery low` });
    }
    // Almost empty in the air: land right where it is.
    if (flying && !this.landing && this.battery < CRITICAL_BATTERY) {
      this.land();
      this.onEvent?.({ droneId: this.id, type: "auto_land", message: `${this.name} landing, battery empty` });
    }

    if (!this.target || this.status !== "flying") return;
    const delta = this.target.map((t, i) => t - this.position[i]) as Vec3;
    const dist = Math.hypot(...delta);
    const step = MAX_SPEED * dtSec;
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

  constructor(
    readonly id: string,
    readonly name: string,
    public position: Vec3,
    private swarmId: string,
    private send?: (msg: DroneCommandMessage) => void,
  ) {}

  private command(command: DroneCommandMessage["command"]) {
    this.send?.({ type: "drone_command", swarmId: this.swarmId, droneId: this.id, command });
  }

  goTo(target: Vec3) {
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

  tick() {}

  applyTelemetry(msg: DroneTelemetryMessage) {
    this.position = msg.position;
    this.status = msg.status;
    // The bridge may send volts (Crazyflie: 3.0 V empty, 4.2 V full) instead of 0..1.
    this.battery = msg.battery > 1 ? Math.min(1, Math.max(0, (msg.battery - 3.0) / 1.2)) : msg.battery;
  }
}

// Turns database rows (or mockDrones) into drones: real -> RealDrone, virtual -> SimDrone.
// Every drone starts on its standby spot from swarm.ts.
export function createSwarm(
  rows: Drone[],
  options: { send?: (msg: DroneCommandMessage) => void; onEvent?: (event: DroneEvent) => void } = {},
): SwarmDrone[] {
  const homes = standbyPositions(rows.length);
  return rows.map((row, i) =>
    row.type === "real"
      ? new RealDrone(row.id, row.name, homes[i], row.swarm_id, options.send)
      : new SimDrone(row.id, row.name, homes[i], options.onEvent),
  );
}
