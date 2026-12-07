"use client";

import { Grid, Line } from "@react-three/drei";
import { useMemo } from "react";
import { BackSide } from "three";
import type { Vec3 } from "@/lib/types";
import type { SimScene } from "./room";
import { Classroom } from "./Classroom";
import { OutdoorField } from "./OutdoorField";
import { SceneText } from "./SceneText";
import type { SimLayers } from "./layers";
import type { SimColors } from "./sim-colors";

/** The 12 edges of a box between two corners (room coordinates), as scene line segment pairs. */
function boxEdges(min: Vec3, max: Vec3, toScene: (point: Vec3) => Vec3): Vec3[] {
  const [x0, y0, z0] = min;
  const [x1, y1, z1] = max;
  const c = (x: number, y: number, z: number) => toScene([x, y, z]);
  const bottom = [c(x0, y0, z0), c(x1, y0, z0), c(x1, y0, z1), c(x0, y0, z1)];
  const top = [c(x0, y1, z0), c(x1, y1, z0), c(x1, y1, z1), c(x0, y1, z1)];
  const edges: Vec3[] = [];
  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4;
    edges.push(bottom[i], bottom[next], top[i], top[next], bottom[i], top[i]);
  }
  return edges;
}

/** Gap between a wall and the letters painted on it, so they do not flicker with it. */
const PAINT = 0.02;
/** Distance from the dimension texts to the edges of the walls and ceiling. */
const EDGE = 0.8;
/** Small, light letters: they tell the size without drawing attention. */
const TEXT_HEIGHT = 0.3;

const metres = (n: number) => `${Math.round(n * 10) / 10} m`;

/**
 * The sizes of the classroom, painted on the walls and the ceiling. Rotations turn a text to face into the room: the
 * back wall faces the audience, the ceiling faces down, the left wall faces right. A low ceiling keeps them lower.
 */
function paintedTexts(W: number, H: number, D: number): { text: string; at: Vec3; rotation: Vec3 }[] {
  const high = Math.max(H - EDGE + 0.25, H * 0.7);
  return [
    // High on the back wall, away from the board.
    { text: `x · width ${metres(W)}`, at: [W / 2, Math.min(high, H - TEXT_HEIGHT), D - PAINT], rotation: [0, 0, 0] },
    { text: `y · height ${metres(H)}`, at: [W - EDGE - 0.25, H / 2, D - PAINT], rotation: [0, 0, Math.PI / 2] },
    { text: `z · length ${metres(D)}`, at: [W * 0.375 + 0.6, H - PAINT, D / 2], rotation: [Math.PI / 2, 0, 0] },
    { text: `z · length ${metres(D)}`, at: [PAINT, Math.min(high, H - TEXT_HEIGHT), D * 0.75], rotation: [0, Math.PI / 2, 0] },
  ];
}

type SimRoomProps = {
  colors: SimColors;
  scene: SimScene;
  layers: SimLayers;
};

/**
 * The stage, seen from the audience. Indoors: the classroom with floor, walls and the real ceiling height, and its
 * furniture. Outdoors: an open field. Both with the geofence, the drawing board, the standby pad and the sizes.
 * `layers` says which of them are shown.
 */
export function SimRoom({ colors, scene, layers }: SimRoomProps) {
  const { stage, toScene, standbyPad: pad } = scene;
  const { width: W, height: H, depth: D } = stage.room;
  const outdoor = stage.area === "outdoor";
  const geofence = useMemo(() => boxEdges(stage.geofence.min, stage.geofence.max, toScene), [stage, toScene]);
  const { board, boardText } = useMemo(() => {
    const [x0, y0, z] = stage.board.min;
    const size = stage.board.size;
    const x1 = x0 + size;
    const y1 = y0 + size;
    return {
      board: [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
        [x0, y0],
      ].map(([x, y]) => toScene([x, y, z])),
      boardText: {
        text: `Drawing board · ${metres(size)} × ${metres(size)} · ${stage.droneCount} drones`,
        at: toScene([x0 + size / 2, Math.max(0.05, y0 - 0.25 * Math.max(1, size / 5)), z]),
        height: 0.22 * Math.max(1, size / 5),
      },
    };
  }, [stage, toScene]);
  const texts = useMemo(() => paintedTexts(W, H, D), [W, H, D]);

  return (
    <group>
      {outdoor ? (
        <OutdoorField colors={colors} scene={scene} trees={layers.furniture} />
      ) : (
        <>
          {/* Walls and ceiling, seen from inside. */}
          <mesh position={[0, H / 2, 0]} receiveShadow>
            <boxGeometry args={[W, H, D]} />
            <meshStandardMaterial color={colors.wall} side={BackSide} roughness={0.95} />
          </mesh>
          <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[W, D]} />
            <meshStandardMaterial color={colors.floor} roughness={0.9} />
          </mesh>
          {layers.furniture && <Classroom colors={colors} height={H} />}
        </>
      )}

      {layers.grid && (
        <Grid
          args={[W, D]}
          position={[0, 0.004, 0]}
          cellSize={1}
          cellThickness={0.6}
          cellColor={colors.grid}
          sectionSize={5}
          sectionThickness={1.2}
          sectionColor={colors.grid}
          fadeDistance={outdoor ? D * 2 : 120}
          followCamera={false}
          infiniteGrid={false}
        />
      )}

      {layers.standbyPad && (
        <mesh position={pad.center} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[pad.width, pad.depth]} />
          <meshStandardMaterial color={colors.white} roughness={0.9} />
        </mesh>
      )}

      {layers.geofence && (
        <Line points={geofence} segments dashed dashSize={0.4} gapSize={0.3} color={colors.detail} lineWidth={1.5} />
      )}
      {layers.board && (
        <>
          <Line points={board} color={colors.dark} lineWidth={1.5} />
          <SceneText text={boardText.text} position={boardText.at} height={boardText.height} color={colors.detail} />
        </>
      )}
      {layers.sizes &&
        !outdoor &&
        texts.map(({ text, at, rotation }) => (
          <SceneText
            key={`${text}${at.join()}`}
            text={text}
            position={toScene(at)}
            rotation={rotation}
            height={TEXT_HEIGHT}
            color={colors.detail}
          />
        ))}
    </group>
  );
}
