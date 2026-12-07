"use client";

import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { Color, Object3D, SphereGeometry, type InstancedMesh } from "three";
import type { SwarmDrone } from "@/lib/drone";
import type { FlightController } from "./flight";
import type { SimScene } from "./room";
import type { SimColors } from "./sim-colors";

/** How many points of trail a drone leaves, and how often: 40 x 50 ms = a trail of 2 seconds. */
const TRAIL_POINTS = 40;
const SAMPLE_MS = 50;
/** The newest dot of the trail; the oldest shrinks to nothing. */
const DOT_RADIUS = 0.035;

const dummy = new Object3D();
const mixed = new Color();

type LoopTrailProps = {
  swarm: SwarmDrone[];
  scene: SimScene;
  controller: FlightController;
  colors: SimColors;
};

/**
 * Repeat mode: the fading line behind every drone of the loop. Dots in one InstancedMesh (one draw
 * call), each smaller and closer to the background the older it is, so the line fades out behind the
 * drone. Written straight into the GPU buffers every frame, no React state.
 */
export function LoopTrail({ swarm, scene, controller, colors }: LoopTrailProps) {
  const mesh = useRef<InstancedMesh>(null);
  const geometry = useMemo(() => new SphereGeometry(DOT_RADIUS, 10, 8), []);
  const capacity = swarm.length * TRAIL_POINTS;
  /** Per drone a ring of scene positions: newest at `head`, `filled` points in use. */
  const trails = useMemo(
    () => swarm.map(() => ({ points: new Float32Array(TRAIL_POINTS * 3), head: 0, filled: 0 })),
    [swarm],
  );
  const lastSample = useRef(0);
  const background = useMemo(() => new Color(colors.canvas), [colors.canvas]);
  const fallback = useMemo(() => new Color(colors.virtual), [colors.virtual]);
  const ledColors = useMemo(() => new Map<string, Color>(), []);

  useLayoutEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(() => {
    const trailMesh = mesh.current;
    if (!trailMesh) return;
    const looping = controller.looping();
    const now = performance.now();
    const sample = now - lastSample.current >= SAMPLE_MS;
    if (sample) lastSample.current = now;

    let count = 0;
    swarm.forEach((drone, i) => {
      const trail = trails[i];
      if (!looping.has(drone.id) || drone.status !== "flying") {
        trail.filled = 0;
        return;
      }
      if (sample) {
        trail.head = (trail.head + 1) % TRAIL_POINTS;
        trail.points.set(scene.toScene(drone.position), trail.head * 3);
        trail.filled = Math.min(trail.filled + 1, TRAIL_POINTS);
      }

      let led = fallback;
      if (drone.led) {
        led = ledColors.get(drone.led) ?? new Color(drone.led);
        ledColors.set(drone.led, led);
      }
      for (let age = 0; age < trail.filled; age++) {
        const k = ((trail.head - age + TRAIL_POINTS) % TRAIL_POINTS) * 3;
        const fade = age / TRAIL_POINTS;
        dummy.position.set(trail.points[k], trail.points[k + 1], trail.points[k + 2]);
        dummy.scale.setScalar(scene.droneScale * (1 - fade));
        dummy.updateMatrix();
        trailMesh.setMatrixAt(count, dummy.matrix);
        trailMesh.setColorAt(count, mixed.copy(led).lerp(background, fade));
        count++;
      }
    });

    trailMesh.count = count;
    trailMesh.instanceMatrix.needsUpdate = true;
    if (trailMesh.instanceColor) trailMesh.instanceColor.needsUpdate = true;
  });

  // Remount when the swarm changes: an InstancedMesh has a fixed capacity. No culling: the dots move.
  return (
    <instancedMesh key={capacity} ref={mesh} args={[geometry, undefined, capacity]} frustumCulled={false}>
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}
