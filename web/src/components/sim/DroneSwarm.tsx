"use client";

import { useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { Color, CylinderGeometry, Object3D, SphereGeometry, Vector3, type InstancedMesh } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Drone, Vec3 } from "@/lib/types";
import { toScene } from "./room";
import type { SimColors } from "./sim-colors";

/** Drawn larger than a real Crazyflie (about 9 cm) so it reads on a projector. */
const BODY_RADIUS = 0.05;
const ROTOR_RADIUS = 0.05;
const ROTOR_OFFSET = 0.09;
const HOVER_HEIGHT = 0.03;
const LED_RADIUS = 0.045;
/** Where a drone's label sits, above the drone. */
const LABEL_HEIGHT = 0.25;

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

type DroneSwarmProps = {
  drones: Drone[];
  /** Position per drone, in room coordinates (y up), same order as `drones`. */
  positions: Vec3[];
  colors: SimColors;
  /** Filled with one label point per real drone, in the order of the real drones in `drones`. */
  labelAnchorsRef?: RefObject<Vector3[]>;
};

/**
 * The swarm in two InstancedMeshes: the dark frames and the glowing LEDs on
 * top, two draw calls for the whole swarm. Matrices and colors are written
 * straight into the GPU buffers, so a change never re-renders 50 React
 * components. LED colors are per drone (setLed later).
 */
export function DroneSwarm({ drones, positions, colors, labelAnchorsRef }: DroneSwarmProps) {
  const frames = useRef<InstancedMesh>(null);
  const leds = useRef<InstancedMesh>(null);
  const frameGeometry = useMemo(() => createFrameGeometry(), []);
  const ledGeometry = useMemo(() => new SphereGeometry(LED_RADIUS, 16, 12), []);

  useLayoutEffect(
    () => () => {
      frameGeometry.dispose();
      ledGeometry.dispose();
    },
    [frameGeometry, ledGeometry],
  );

  useLayoutEffect(() => {
    const frameMesh = frames.current;
    const ledMesh = leds.current;
    if (!frameMesh || !ledMesh) return;
    const dummy = new Object3D();
    const virtual = new Color(colors.virtual);
    const real = new Color(colors.real);
    const anchors: Vector3[] = [];

    drones.forEach((drone, i) => {
      const [x, y, z] = toScene(positions[i] ?? [0, 0, 0]);
      dummy.position.set(x, y + HOVER_HEIGHT, z);
      dummy.updateMatrix();
      frameMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, y + HOVER_HEIGHT + 0.03, z);
      dummy.updateMatrix();
      ledMesh.setMatrixAt(i, dummy.matrix);
      ledMesh.setColorAt(i, drone.type === "real" ? real : virtual);

      if (drone.type === "real") anchors.push(new Vector3(x, y + LABEL_HEIGHT, z));
    });

    for (const mesh of [frameMesh, ledMesh]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    if (labelAnchorsRef) labelAnchorsRef.current = anchors;
  }, [drones, positions, colors, labelAnchorsRef]);

  // Remount when the swarm size changes: an InstancedMesh has a fixed count.
  return (
    <group key={drones.length}>
      <instancedMesh ref={frames} args={[frameGeometry, undefined, drones.length]} castShadow>
        <meshStandardMaterial color={colors.ink} roughness={0.6} />
      </instancedMesh>
      <instancedMesh ref={leds} args={[ledGeometry, undefined, drones.length]}>
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  );
}
