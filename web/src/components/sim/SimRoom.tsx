"use client";

import { Grid, Line } from "@react-three/drei";
import { useMemo } from "react";
import { BackSide } from "three";
import { standbyPositions } from "@/lib/swarm";
import type { Vec3 } from "@/lib/types";
import { BOARD, GEOFENCE, ROOM, toScene } from "./room";
import { Classroom } from "./Classroom";
import { SceneText } from "./SceneText";
import type { SimLayers } from "./layers";
import type { SimColors } from "./sim-colors";

const W = ROOM.width;
const H = ROOM.height;
const D = ROOM.depth;

/** The 12 edges of a box between two corners (room coordinates), as scene line segment pairs. */
function boxEdges(min: Vec3, max: Vec3): Vec3[] {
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

/**
 * The sizes of the room, painted on the walls and the ceiling. Rotations turn a text to face into the room: the back wall faces the
 * audience, the ceiling faces down, the left wall faces right.
 */
const PAINTED_TEXTS: { text: string; at: Vec3; rotation: Vec3; height: number }[] = [
  // High on the back wall, away from the board.
  { text: `x · width ${W} m`, at: [W / 2, H - EDGE + 0.25, D - PAINT], rotation: [0, 0, 0], height: TEXT_HEIGHT },
  {
    text: `y · height ${H} m`,
    at: [W - EDGE - 0.25, H / 2 + 1.5, D - PAINT],
    rotation: [0, 0, Math.PI / 2],
    height: TEXT_HEIGHT,
  },
  {
    text: `z · length ${D} m`,
    at: [W * 0.375 + 0.6, H - PAINT, D / 2],
    rotation: [Math.PI / 2, 0, 0],
    height: TEXT_HEIGHT,
  },
  {
    text: `z · length ${D} m`,
    at: [PAINT, H - EDGE - 0.25, D * 0.75],
    rotation: [0, Math.PI / 2, 0],
    height: TEXT_HEIGHT,
  },
];

/** The name of the board, under it. */
const BOARD_TEXT = {
  text: `Drawing board · ${BOARD.size} × ${BOARD.size} m`,
  at: [BOARD.min[0] + BOARD.size / 2, BOARD.min[1] - 0.25, BOARD.min[2]] as Vec3,
  height: 0.22,
};

type SimRoomProps = {
  colors: SimColors;
  droneCount: number;
  layers: SimLayers;
};

/**
 * The classroom, seen from inside: floor, walls and ceiling, furniture, the
 * geofence, the drawing board, the standby pad and the sizes along x, y and z.
 * `layers` says which of them are shown.
 */
export function SimRoom({ colors, droneCount, layers }: SimRoomProps) {
  const geofence = useMemo(() => boxEdges(GEOFENCE.min, GEOFENCE.max), []);
  const board = useMemo(() => {
    const [x0, y0, z] = BOARD.min;
    const x1 = x0 + BOARD.size;
    const y1 = y0 + BOARD.size;
    return [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
      [x0, y0],
    ].map(([x, y]) => toScene([x, y, z]));
  }, []);

  // Standby pad: the floor under the standby grid, with one spacing around it.
  const pad = useMemo(() => {
    const spots = standbyPositions(Math.max(droneCount, 1));
    const xs = spots.map((p) => p[0]);
    const zs = spots.map((p) => p[2]);
    const gap = ROOM.minDistH;
    const [x0, x1] = [Math.min(...xs) - gap, Math.max(...xs) + gap];
    const [z0, z1] = [Math.min(...zs) - gap, Math.max(...zs) + gap];
    return { center: toScene([(x0 + x1) / 2, 0.01, (z0 + z1) / 2]), width: x1 - x0, depth: z1 - z0 };
  }, [droneCount]);

  return (
    <group>
      {/* Walls and ceiling, seen from inside. */}
      <mesh position={[0, H / 2, 0]} receiveShadow>
        <boxGeometry args={[W, H, D]} />
        <meshStandardMaterial color={colors.wall} side={BackSide} roughness={0.95} />
      </mesh>

      <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial color={colors.floor} roughness={0.9} />
      </mesh>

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
          fadeDistance={120}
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

      {layers.furniture && <Classroom colors={colors} />}

      {layers.geofence && (
        <Line points={geofence} segments dashed dashSize={0.4} gapSize={0.3} color={colors.detail} lineWidth={1.5} />
      )}
      {layers.board && (
        <>
          <Line points={board} color={colors.dark} lineWidth={1.5} />
          <SceneText
            text={BOARD_TEXT.text}
            position={toScene(BOARD_TEXT.at)}
            height={BOARD_TEXT.height}
            color={colors.detail}
          />
        </>
      )}
      {layers.sizes &&
        PAINTED_TEXTS.map(({ text, at, rotation, height }) => (
          <SceneText
            key={`${text}${at.join()}`}
            text={text}
            position={toScene(at)}
            rotation={rotation}
            height={height}
            color={colors.detail}
          />
        ))}
    </group>
  );
}
