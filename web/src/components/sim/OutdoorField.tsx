"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { Color, Matrix4, Quaternion, Vector3, type InstancedMesh } from "three";
import type { Vec3 } from "@/lib/types";
import type { SimScene } from "./room";
import type { SimColors } from "./sim-colors";

/** The grass reaches this far past the field on every side, so the horizon is not a cliff. */
const GRASS_MARGIN = 4;

type Tree = { at: Vec3; height: number; crown: number };

/**
 * Trees around the field, never inside the flight zone: two rows along the sides and one row far behind the
 * standby grid. Seeded by position, so they stand still between renders. Room coordinates.
 */
function treesAround(scene: SimScene): Tree[] {
  const { room, geofence } = scene.stage;
  const trees: Tree[] = [];
  const size = (i: number) => 0.8 + ((i * 37) % 10) / 20;
  const sides = [geofence.min[0] - 4, geofence.max[0] + 4];
  for (let z = 4, i = 0; z < room.depth - 2; z += 5.5, i++) {
    sides.forEach((x, side) => {
      const s = size(i + side * 3);
      trees.push({ at: [x + (side ? 1 : -1) * ((i % 3) - 1), 0, z], height: 3.2 * s, crown: 2.6 * s });
    });
  }
  for (let x = 2, i = 0; x < room.width - 1; x += 4.5, i++) {
    const s = size(i + 5);
    trees.push({ at: [x, 0, room.depth - 1.5 + (i % 2)], height: 3.6 * s, crown: 3 * s });
  }
  return trees;
}

const scratch = { matrix: new Matrix4(), position: new Vector3(), rotation: new Quaternion(), scale: new Vector3() };
const tint = new Color();

/** All trunks or all crowns in one instanced mesh: one draw call each. */
function TreeParts({ trees, part, colors, toScene }: { trees: Tree[]; part: "trunk" | "crown"; colors: SimColors; toScene: SimScene["toScene"] }) {
  const ref = useRef<InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const { matrix, position, rotation, scale } = scratch;
    const crowns = [colors.leaf, colors.lime];
    trees.forEach(({ at, height, crown }, i) => {
      if (part === "trunk") {
        position.set(...toScene([at[0], height / 2, at[2]]));
        scale.set(0.35, height, 0.35);
        tint.set(colors.wood);
      } else {
        position.set(...toScene([at[0], height + crown * 0.3, at[2]]));
        scale.set(crown, crown * 1.1, crown);
        tint.set(crowns[i % crowns.length]);
      }
      mesh.setMatrixAt(i, matrix.compose(position, rotation, scale));
      mesh.setColorAt(i, tint);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [trees, part, colors, toScene]);

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, trees.length]} castShadow receiveShadow>
      {part === "trunk" ? <cylinderGeometry args={[0.5, 0.5, 1, 12]} /> : <sphereGeometry args={[0.5, 16, 12]} />}
      <meshStandardMaterial roughness={0.85} />
    </instancedMesh>
  );
}

/**
 * The outdoor stage: a big field of grass under the open sky (the view's background), with trees around it. No
 * walls and no ceiling: the board grows with the drones (stageFor in lib/swarm.ts). Static: three draw calls.
 */
export function OutdoorField({ colors, scene, trees: showTrees }: { colors: SimColors; scene: SimScene; trees: boolean }) {
  const { room } = scene.stage;
  const trees = useMemo(() => treesAround(scene), [scene]);
  const grass = { width: room.width + 2 * GRASS_MARGIN, depth: room.depth + 2 * GRASS_MARGIN };

  return (
    <group>
      <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[grass.width, grass.depth]} />
        <meshStandardMaterial color={colors.glass} roughness={1} />
      </mesh>
      {showTrees && trees.length > 0 && (
        <>
          <TreeParts key={`trunk${trees.length}`} trees={trees} part="trunk" colors={colors} toScene={scene.toScene} />
          <TreeParts key={`crown${trees.length}`} trees={trees} part="crown" colors={colors} toScene={scene.toScene} />
        </>
      )}
    </group>
  );
}
