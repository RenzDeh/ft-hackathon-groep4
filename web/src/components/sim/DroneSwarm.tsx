"use client";

import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { Color, CylinderGeometry, Object3D, SphereGeometry, Vector3, type InstancedMesh } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { SwarmDrone } from "@/lib/drone";
import type { Vec3 } from "@/lib/types";
import type { FlightController } from "./flight";
import type { SimScene } from "./room";
import type { SimColors } from "./sim-colors";

/** Drawn larger than a real Crazyflie (about 9 cm) so it reads on a projector. */
const BODY_RADIUS = 0.05;
const ROTOR_RADIUS = 0.05;
const ROTOR_OFFSET = 0.09;
const HOVER_HEIGHT = 0.03;
const LED_RADIUS = 0.045;
/** Where a drone's label sits, above the drone. */
const LABEL_HEIGHT = 0.25;
/** A crashed drone falls (SimDrone in lib/drone.ts) and lies tilted on the floor. */
const CRASH_TILT = 0.5;
/** A long frame (another tab, a debugger) never makes the drones jump further than this. */
const MAX_FRAME_SEC = 0.1;

/** A drone seen from above: a centre with four rotors (the design system's drone icon, in 3D). */
function createFrameGeometry() {
  const parts = [new CylinderGeometry(BODY_RADIUS, BODY_RADIUS, 0.03, 20)];
  for (const [x, z] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ]) {
    const rotor = new CylinderGeometry(ROTOR_RADIUS, ROTOR_RADIUS, 0.01, 20);
    rotor.translate(x * ROTOR_OFFSET, 0.01, z * ROTOR_OFFSET);
    parts.push(rotor);
  }
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return geometry;
}

/** Scratch object, reused every frame. */
const dummy = new Object3D();

/** One Color per hex, so a frame never allocates. */
const colorCache = new Map<string, Color>();
function palette(hex: string) {
  let color = colorCache.get(hex);
  if (!color) {
    color = new Color(hex);
    colorCache.set(hex, color);
  }
  return color;
}

/** landed: on the floor in the room after land() or an emergency stop, not on the standby pad. */
export type SwarmCounts = { flying: number; crashed: number; landed: number };

type DroneSwarmProps = {
  swarm: SwarmDrone[];
  /** The stage: room to scene coordinates, and how big a drone is drawn. */
  scene: SimScene;
  controller: FlightController;
  colors: SimColors;
  /** No flying: a drone is shown at its target right away, a crashed one on the floor. */
  reducedMotion: boolean;
  /** The drones with a label, in the order of the labels in the DOM. */
  labelIds: string[];
  /** Filled every frame with one label point per id in `labelIds`. */
  labelAnchorsRef: RefObject<Vector3[]>;
  /** Called when the number of flying, crashed or landed drones changes, never every frame. */
  onCounts?: (counts: SwarmCounts) => void;
};

/**
 * The swarm in two InstancedMeshes: the dark frames and the glowing LEDs on
 * top, two draw calls for the whole swarm. Every frame the flight plan gives
 * out its commands, the drones move, and matrices and LED colors go straight
 * into the GPU buffers: no React state per frame, so hundreds of drones stay smooth.
 */
export function DroneSwarm({
  swarm,
  scene,
  controller,
  colors,
  reducedMotion,
  labelIds,
  labelAnchorsRef,
  onCounts,
}: DroneSwarmProps) {
  const frames = useRef<InstancedMesh>(null);
  const leds = useRef<InstancedMesh>(null);
  const frameGeometry = useMemo(() => createFrameGeometry(), []);
  const ledGeometry = useMemo(() => new SphereGeometry(LED_RADIUS, 16, 12), []);
  /** Drone index -> place of its label in `labelIds`. */
  const labelSlot = useMemo(() => {
    const slot = new Map(labelIds.map((id, k) => [id, k]));
    const result = new Map<number, number>();
    swarm.forEach((d, i) => {
      const k = slot.get(d.id);
      if (k !== undefined) result.set(i, k);
    });
    return result;
  }, [swarm, labelIds]);
  const counts = useRef<SwarmCounts>({ flying: -1, crashed: -1, landed: -1 });

  useLayoutEffect(
    () => () => {
      frameGeometry.dispose();
      ledGeometry.dispose();
    },
    [frameGeometry, ledGeometry],
  );

  useLayoutEffect(() => {
    labelAnchorsRef.current = labelIds.map(() => new Vector3());
  }, [labelIds, labelAnchorsRef]);

  useFrame((_, delta) => {
    const frameMesh = frames.current;
    const ledMesh = leds.current;
    if (!frameMesh || !ledMesh) return;
    const dt = Math.min(delta, MAX_FRAME_SEC);
    const { toScene, droneScale: scale } = scene;

    controller.update(performance.now());
    let flying = 0;
    let crashed = 0;
    let landed = 0;

    swarm.forEach((drone, i) => {
      drone.tick(dt);
      let position: Vec3 = drone.position;
      let tilt = 0;

      if (drone.status === "crashed") {
        crashed++;
        // Reduced motion: no fall, the drone is shown on the floor right away.
        if (reducedMotion) position = [drone.position[0], 0, drone.position[2]];
        if (position[1] <= 0) tilt = CRASH_TILT;
      } else {
        if (drone.status === "flying") flying++;
        else if (drone.status === "landed") landed++;
        // Reduced motion: no flying, the drone is shown where it goes.
        if (reducedMotion && drone.target) position = drone.target;
      }

      const [x, y, z] = toScene(position);
      dummy.position.set(x, y + HOVER_HEIGHT * scale, z);
      dummy.rotation.set(0, 0, tilt);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      frameMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.y += 0.03 * scale;
      dummy.updateMatrix();
      ledMesh.setMatrixAt(i, dummy.matrix);
      ledMesh.setColorAt(i, palette(ledColor(drone, colors)));

      const slot = labelSlot.get(i);
      if (slot !== undefined) labelAnchorsRef.current[slot]?.set(x, y + LABEL_HEIGHT * scale, z);
    });

    frameMesh.instanceMatrix.needsUpdate = true;
    ledMesh.instanceMatrix.needsUpdate = true;
    if (ledMesh.instanceColor) ledMesh.instanceColor.needsUpdate = true;

    const now = counts.current;
    if (flying !== now.flying || crashed !== now.crashed || landed !== now.landed) {
      counts.current = { flying, crashed, landed };
      onCounts?.(counts.current);
    }
  });

  // Remount when the swarm changes: an InstancedMesh has a fixed count.
  // No frustum culling: the drones move, a bounding sphere would go stale.
  return (
    <group key={swarm.length}>
      <instancedMesh ref={frames} args={[frameGeometry, undefined, swarm.length]} castShadow frustumCulled={false}>
        <meshStandardMaterial color={colors.ink} roughness={0.6} />
      </instancedMesh>
      <instancedMesh ref={leds} args={[ledGeometry, undefined, swarm.length]} frustumCulled={false}>
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

/**
 * The LED: the colour of its line while a drone flies the drawing, its swarm
 * colour on the ground (virtual cyan, real lime), off when it crashed.
 */
function ledColor(drone: SwarmDrone, colors: SimColors) {
  if (drone.status === "crashed") return colors.dark;
  if (drone.status === "flying" && drone.led) return drone.led;
  return drone.type === "real" ? colors.real : colors.virtual;
}
