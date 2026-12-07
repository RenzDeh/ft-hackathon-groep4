"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { Color, Euler, Matrix4, Quaternion, Vector3, type InstancedMesh } from "three";
import type { Vec3 } from "@/lib/types";
import { ROOM, toScene } from "./room";
import type { SimColors } from "./sim-colors";

const W = ROOM.width;
const D = ROOM.depth;
/** Gap a piece of furniture keeps from the ceiling. */
const CEILING_GAP = 0.05;

type Shape = "box" | "sphere" | "cylinder";

/**
 * One piece of furniture: a box, ball or cylinder that fits in a box of
 * `size` ([x, y, z] in metres) whose bottom centre is `base`. Room coordinates.
 */
type Solid = { shape: Shape; base: Vec3; size: Vec3; color: string; rotation?: Vec3 };

/*
 * The classroom keeps the flight zone (x 3 to 13, from z 27 to the back wall)
 * free: everything there stands along the walls. The student desks leave an
 * aisle in the middle (x 6 to 10), so the audience at the front sees the
 * standby grid on the floor at the back.
 */
const DESK_ROWS = [5, 8, 11, 14, 17, 20];
const DESK_COLUMNS = [2.5, 4.5, 11.5, 13.5];
const WINDOWS_LEFT = [3.5, 8.5, 13.5, 18.5, 23.5];
const WINDOWS_RIGHT = [8.5, 13.5, 18.5];
const DOORS = [3, 24];

/** All the furniture of the classroom with ceiling height H, in room coordinates. Nothing pokes through the ceiling. */
function classroomSolids(c: SimColors, H: number): Solid[] {
  const solids: Solid[] = [];
  const bright = [c.yellow, c.cyan, c.pink, c.lime, c.violet, c.orange];
  const flowers = [c.pink, c.yellow, c.violet, c.red];
  const box = (base: Vec3, size: Vec3, color: string) => solids.push({ shape: "box", base, size, color });
  const ball = ([x, y, z]: Vec3, d: number, color: string) =>
    solids.push({ shape: "sphere", base: [x, y - d / 2, z], size: [d, d, d], color });
  const cylinder = (base: Vec3, size: Vec3, color: string, rotation?: Vec3) =>
    solids.push({ shape: "cylinder", base, size, color, rotation });

  /** A potted plant standing at `base`, with flowers or without. */
  const plant = ([x, y, z]: Vec3, bloom: boolean, seed = 0) => {
    cylinder([x, y, z], [0.26, 0.24, 0.26], c.orange);
    ball([x, y + 0.42, z], 0.42, c.leaf);
    ball([x + 0.1, y + 0.55, z - 0.06], 0.24, c.lime);
    if (!bloom) return;
    [
      [-0.12, 0.62, 0.08],
      [0.08, 0.68, 0.1],
      [0.14, 0.5, -0.12],
      [-0.06, 0.7, -0.1],
    ].forEach(([dx, dy, dz], i) => ball([x + dx, y + dy, z + dz], 0.09, flowers[(i + seed) % flowers.length]));
  };

  /** A big plant on the floor. */
  const floorPlant = ([x, , z]: Vec3) => {
    cylinder([x, 0, z], [0.5, 0.5, 0.5], c.orange);
    cylinder([x, 0.5, z], [0.05, 0.6, 0.05], c.wood);
    ball([x, 1.25, z], 0.85, c.leaf);
    ball([x + 0.15, 1.6, z - 0.1], 0.55, c.lime);
    ball([x - 0.15, 1.75, z + 0.1], 0.45, c.leaf);
  };

  /**
   * Low cupboards against a side wall, from z0 to z1, with coloured doors.
   * `side` is +1 against the left wall (x = 0) and -1 against the right wall.
   */
  const cupboards = (side: 1 | -1, z0: number, z1: number, height: number, doors: string[]) => {
    const wall = side === 1 ? 0 : W;
    const depth = 0.6;
    const length = z1 - z0;
    box([wall + (side * depth) / 2, 0, (z0 + z1) / 2], [depth, height, length], c.white);
    box([wall + (side * depth) / 2, height, (z0 + z1) / 2], [depth + 0.04, 0.04, length + 0.04], c.wood);
    const count = Math.round(length / 0.8);
    const width = length / count;
    for (let i = 0; i < count; i++) {
      const z = z0 + width * (i + 0.5);
      box([wall + side * (depth + 0.01), 0.08, z], [0.02, height - 0.16, width - 0.06], doors[i % doors.length]);
      ball([wall + side * (depth + 0.04), height - 0.25, z + (i % 2 ? -1 : 1) * (width / 2 - 0.12)], 0.05, c.ink);
    }
  };

  /** A window in a side wall: glass, frame, panes, and a sill for the low ones. */
  const addWindow = (side: 1 | -1, z: number, y0: number, fullHeight: number) => {
    // A low ceiling cuts the window short, or leaves no room for it at all.
    const height = Math.min(fullHeight, H - 0.3 - y0);
    if (height < 0.6) return;
    const wall = side === 1 ? 0 : W;
    const width = 4.2;
    box([wall + side * 0.02, y0, z], [0.04, height, width], c.glass);
    box([wall + side * 0.06, y0 - 0.04, z], [0.1, 0.08, width + 0.1], c.detail);
    box([wall + side * 0.06, y0 + height - 0.04, z], [0.1, 0.08, width + 0.1], c.detail);
    [-1, 1].forEach((end) =>
      box([wall + side * 0.06, y0, z + (end * (width + 0.02)) / 2], [0.1, height, 0.08], c.detail),
    );
    [-0.7, 0.7].forEach((dz) => box([wall + side * 0.05, y0, z + dz], [0.06, height, 0.05], c.detail));
    if (height > 3) {
      box([wall + side * 0.05, y0 + height * 0.72, z], [0.06, 0.05, width], c.detail);
      box([wall + side * 0.15, y0 - 0.08, z], [0.3, 0.04, width + 0.2], c.white);
    }
  };

  /** A pinboard on a wall with notes and drawings on it. `normal` points from the wall into the room. */
  const pinboard = (center: Vec3, width: number, height: number, normal: Vec3) => {
    const [nx, , nz] = normal;
    const sized = (w: number, h: number, t: number): Vec3 => (nx !== 0 ? [t, h, w] : [w, h, t]);
    const at = (along: number, y: number, out: number): Vec3 => [
      center[0] + nx * out + (nx === 0 ? along : 0),
      y,
      center[2] + nz * out + (nz === 0 ? along : 0),
    ];
    box(at(0, center[1] - 0.05, 0.02), sized(width + 0.1, height + 0.1, 0.03), c.wood);
    box(at(0, center[1], 0.04), sized(width, height, 0.02), c.woodLight);
    const notes = Math.floor(width / 0.6);
    for (let i = 0; i < notes; i++) {
      const along = -width / 2 + 0.35 + i * ((width - 0.7) / Math.max(notes - 1, 1));
      const y = center[1] + 0.15 + (i % 2) * (height - 0.75);
      box(at(along, y, 0.055), sized(0.42, 0.5, 0.01), i % 3 === 1 ? c.white : bright[i % bright.length]);
    }
  };

  // Skirting boards along the four walls.
  box([W / 2, 0, 0.01], [W, 0.1, 0.02], c.detail);
  box([W / 2, 0, D - 0.01], [W, 0.1, 0.02], c.detail);
  box([0.01, 0, D / 2], [0.02, 0.1, D], c.detail);
  box([W - 0.01, 0, D / 2], [0.02, 0.1, D], c.detail);

  // Left wall: a row of tall windows with high windows above them, and cupboards under them.
  WINDOWS_LEFT.forEach((z) => {
    addWindow(1, z, 1.2, 3.8);
    addWindow(1, z, 5.6, 2.4);
  });
  cupboards(1, 1.4, 25.6, 0.9, [
    c.yellow,
    c.white,
    c.cyan,
    c.white,
    c.pink,
    c.white,
    c.lime,
    c.white,
    c.violet,
    c.white,
  ]);
  [3, 8.5, 14, 19.5, 24.5].forEach((z, i) => plant([0.3, 0.94, z], i % 2 === 0, i));
  // A stack of books and a box of crayons on the cupboards.
  [c.blue, c.red, c.lime].forEach((color, i) => box([0.3, 0.94 + i * 0.06, 11.2], [0.3, 0.06, 0.42 - i * 0.04], color));
  box([0.3, 0.94, 16.8], [0.25, 0.12, 0.4], c.yellow);
  pinboard([0, 1.6, 31.5], 4, 1.4, [1, 0, 0]);

  // Right wall: two doors, high windows, cubbies with coloured bins, a bookcase and a clock.
  DOORS.forEach((z) => {
    box([W - 0.02, 0, z], [0.04, 2.35, 1.25], c.white);
    box([W - 0.06, 0, z], [0.04, 2.2, 1.05], c.wood);
    box([W - 0.085, 1.3, z], [0.01, 0.6, 0.4], c.glass);
    box([W - 0.12, 1.0, z + 0.38], [0.06, 0.04, 0.16], c.ink);
  });
  WINDOWS_RIGHT.forEach((z) => addWindow(-1, z, 5.6, 2.4));

  box([W - 0.25, 0, 8], [0.5, 1.0, 5.2], c.white);
  box([W - 0.25, 1.0, 8], [0.54, 0.04, 5.24], c.wood);
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 6; i++) {
      box([W - 0.51, 0.1 + row * 0.45, 5.85 + i * 0.86], [0.02, 0.36, 0.78], bright[(i + row * 3) % bright.length]);
    }
  }
  plant([W - 0.25, 1.04, 6.2], true, 1);
  plant([W - 0.25, 1.04, 9.8], false);
  pinboard([W, 1.6, 8], 5, 1.3, [-1, 0, 0]);

  // Bookcase: back, sides, shelves and rows of books.
  const shelf = { z: 14.75, length: 3 };
  box([W - 0.02, 0, shelf.z], [0.04, 2.0, shelf.length], c.white);
  [-1, 1].forEach((end) => box([W - 0.2, 0, shelf.z + (end * shelf.length) / 2], [0.4, 2.0, 0.04], c.white));
  [0, 0.66, 1.32, 1.97].forEach((y) => box([W - 0.2, y, shelf.z], [0.4, 0.03, shelf.length], c.white));
  [0.03, 0.69, 1.35].forEach((y, level) => {
    for (let i = 0; i < 18; i++) {
      if ((i + level) % 7 === 6) continue;
      const height = 0.38 + ((i * 7 + level * 3) % 5) * 0.04;
      const colors = [c.blue, c.red, c.yellow, c.leaf, c.violet, c.orange, c.cyan];
      box([W - 0.22, y, shelf.z - 1.35 + i * 0.16], [0.28, height, 0.12], colors[(i + level * 2) % colors.length]);
    }
  });
  plant([W - 0.2, 2.0, shelf.z + 1], true, 2);

  cylinder([W - 0.03, 3.1, shelf.z], [0.7, 0.05, 0.7], c.white, [0, 0, Math.PI / 2]);
  cylinder([W - 0.02, 3.08, shelf.z], [0.78, 0.04, 0.78], c.ink, [0, 0, Math.PI / 2]);
  box([W - 0.07, 3.45, shelf.z], [0.01, 0.24, 0.03], c.ink);
  box([W - 0.07, 3.43, shelf.z - 0.08], [0.01, 0.03, 0.18], c.ink);

  cupboards(-1, 18, 22.4, 0.9, [c.violet, c.white, c.orange, c.white, c.cyan]);
  plant([W - 0.3, 0.94, 19], true, 3);
  plant([W - 0.3, 0.94, 21.4], false);
  // Recycling bins near the back.
  [c.yellow, c.blue, c.leaf].forEach((color, i) => box([W - 0.3, 0, 26.5 + i * 0.55], [0.42, 0.6, 0.45], color));

  // Back wall, on both sides of the flight zone: tall cupboards, posters and plants.
  [1.5, W - 1.5].forEach((x, side) => {
    box([x, 0, D - 0.3], [2.6, 2.0, 0.6], c.white);
    box([x, 2.0, D - 0.3], [2.64, 0.04, 0.64], c.wood);
    [-0.85, 0, 0.85].forEach((dx, i) =>
      box(
        [x + dx, 0.08, D - 0.61],
        [0.8, 1.84, 0.02],
        [c.pink, c.white, c.cyan, c.yellow, c.white, c.lime][side * 3 + i],
      ),
    );
    plant([x - 0.8, 2.04, D - 0.3], true, side);
    [c.red, c.blue].forEach((color, i) => box([x + 0.6, 2.04 + i * 0.07, D - 0.3], [0.4, 0.07, 0.3], color));
    // A poster with coloured shapes.
    box([x, 3.0, D - 0.015], [1.6, 1.3, 0.02], c.woodLight);
    box([x - 0.35, 3.25, D - 0.03], [0.5, 0.5, 0.01], side ? c.violet : c.cyan);
    ball([x + 0.35, 3.8, D - 0.04], 0.45, side ? c.yellow : c.pink);
    box([x, 3.12, D - 0.03], [1.3, 0.08, 0.01], c.lime);
  });
  floorPlant([0.6, 0, 34.7]);
  floorPlant([W - 0.6, 0, 34.7]);

  // The teacher's desk, left of the flight zone, with a globe.
  const teacher: Vec3 = [1.7, 0, 28.5];
  box([teacher[0], 0.72, teacher[2]], [0.9, 0.05, 1.8], c.wood);
  [-1, 1].forEach((end) => box([teacher[0], 0, teacher[2] + end * 0.85], [0.85, 0.72, 0.05], c.white));
  box([teacher[0] + 0.42, 0.1, teacher[2]], [0.03, 0.55, 1.7], c.white);
  box([teacher[0] - 0.75, 0.42, teacher[2]], [0.44, 0.05, 0.44], c.blue);
  box([teacher[0] - 0.95, 0.46, teacher[2]], [0.04, 0.45, 0.44], c.blue);
  box([teacher[0] - 0.75, 0, teacher[2]], [0.06, 0.42, 0.06], c.detail);
  cylinder([teacher[0], 0.77, teacher[2] - 0.5], [0.16, 0.03, 0.16], c.dark);
  cylinder([teacher[0], 0.8, teacher[2] - 0.5], [0.03, 0.2, 0.03], c.dark);
  ball([teacher[0], 1.15, teacher[2] - 0.5], 0.34, c.cyan);
  ball([teacher[0] + 0.07, 1.2, teacher[2] - 0.42], 0.22, c.lime);
  ball([teacher[0] + 0.1, 0.81, teacher[2] + 0.5], 0.08, c.red);
  [c.yellow, c.violet].forEach((color, i) =>
    box([teacher[0] - 0.1, 0.77 + i * 0.05, teacher[2] + 0.1], [0.3, 0.05, 0.4], color),
  );

  // Rows of student desks, facing the board, each with two coloured chairs.
  DESK_ROWS.forEach((z, row) =>
    DESK_COLUMNS.forEach((x, column) => {
      box([x, 0.72, z], [1.3, 0.04, 0.6], c.woodLight);
      [-1, 1].forEach((end) => box([x + end * 0.6, 0, z], [0.04, 0.72, 0.5], c.detail));
      box([x, 0.4, z + 0.22], [1.16, 0.25, 0.02], c.detail);
      [-0.33, 0.33].forEach((dx, seat) => {
        const color = bright[(row * 5 + column * 2 + seat) % bright.length];
        const chair = x + dx;
        box([chair, 0.42, z - 0.55], [0.42, 0.04, 0.4], color);
        box([chair, 0.48, z - 0.77], [0.42, 0.38, 0.03], color);
        [-1, 1].forEach((end) => box([chair + end * 0.19, 0, z - 0.6], [0.03, 0.42, 0.34], c.detail));
        if ((row + column + seat) % 3 === 0) box([chair, 0.74, z - 0.05], [0.3, 0.015, 0.22], c.white);
        if ((row * 2 + column + seat) % 5 === 1) box([chair + 0.1, 0.74, z + 0.12], [0.2, 0.05, 0.07], color);
      });
    }),
  );

  // Front of the room, behind the audience: the operator desk with the bridge laptop, a rug and bean bags.
  const desk: Vec3 = [3, 0, 2];
  box([desk[0], 0.74, desk[2]], [1.8, 0.05, 0.8], c.woodLight);
  [-1, 1].forEach((sx) =>
    [-1, 1].forEach((sz) => box([desk[0] + sx * 0.8, 0, desk[2] + sz * 0.33], [0.05, 0.74, 0.05], c.detail)),
  );
  box([desk[0], 0.79, desk[2] - 0.1], [0.34, 0.015, 0.24], c.ink);
  box([desk[0], 0.8, desk[2] + 0.03], [0.34, 0.22, 0.015], c.ink);
  box([desk[0], 0.45, desk[2] - 0.6], [0.48, 0.05, 0.48], c.blue);
  box([desk[0], 0.5, desk[2] - 0.83], [0.48, 0.5, 0.05], c.blue);
  box([desk[0], 0, desk[2] - 0.6], [0.06, 0.45, 0.06], c.detail);
  box([12.5, 0, 1.8], [4, 0.015, 2.4], c.violet);
  box([12.5, 0.015, 1.8], [3.4, 0.005, 1.8], c.pink);
  [
    [11.4, 1.5, c.yellow],
    [12.6, 2.3, c.cyan],
    [13.7, 1.4, c.lime],
  ].forEach(([x, z, color]) =>
    solids.push({
      shape: "sphere",
      base: [x as number, 0.02, z as number],
      size: [0.8, 0.5, 0.8],
      color: color as string,
    }),
  );
  pinboard([W / 2 + 3, 1.6, 0], 4, 1.3, [0, 0, 1]);

  return solids.filter(({ base, size }) => base[1] + size[1] <= H - CEILING_GAP);
}

const scratch = { matrix: new Matrix4(), position: new Vector3(), rotation: new Quaternion(), scale: new Vector3() };
const euler = new Euler();
const tint = new Color();

/** All solids of one shape in one instanced mesh: one draw call. */
function Solids({ shape, solids }: { shape: Shape; solids: Solid[] }) {
  const ref = useRef<InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const { matrix, position, rotation, scale } = scratch;
    solids.forEach(({ base, size, color, rotation: turn = [0, 0, 0] }, i) => {
      position.set(...toScene([base[0], base[1] + size[1] / 2, base[2]]));
      rotation.setFromEuler(euler.set(...turn));
      scale.set(...size);
      mesh.setMatrixAt(i, matrix.compose(position, rotation, scale));
      mesh.setColorAt(i, tint.set(color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [solids]);

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, solids.length]} castShadow receiveShadow>
      {shape === "box" && <boxGeometry />}
      {shape === "sphere" && <sphereGeometry args={[0.5, 20, 14]} />}
      {shape === "cylinder" && <cylinderGeometry args={[0.5, 0.5, 1, 24]} />}
      <meshStandardMaterial roughness={0.8} />
    </instancedMesh>
  );
}

const SHAPES: Shape[] = ["box", "sphere", "cylinder"];

/**
 * A lively classroom around the flight zone: windows, doors, rows of desks
 * with coloured chairs, cupboards, a bookcase, pinboards, plants with
 * flowers and ceiling lights. Static: three draw calls for all of it.
 */
export function Classroom({ colors, height: H }: { colors: SimColors; /** Ceiling height, in metres. */ height: number }) {
  const byShape = useMemo(() => {
    const solids = classroomSolids(colors, H);
    return SHAPES.map((shape) => ({ shape, solids: solids.filter((solid) => solid.shape === shape) }));
  }, [colors, H]);

  return (
    <group>
      {byShape.map(({ shape, solids }) => (
        <Solids key={`${shape}${solids.length}`} shape={shape} solids={solids} />
      ))}

      {/* Rows of lights in the ceiling. */}
      {[4, 10, 16, 22, 28, 34].flatMap((z) =>
        [W / 4, W / 2, (W * 3) / 4].map((x) => (
          <mesh key={`${x}${z}`} position={toScene([x, H - 0.02, z])} rotation={[Math.PI / 2, 0, 0]}>
            <planeGeometry args={[3, 0.4]} />
            <meshBasicMaterial color={colors.white} toneMapped={false} />
          </mesh>
        )),
      )}
    </group>
  );
}
