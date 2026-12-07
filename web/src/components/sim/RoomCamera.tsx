"use client";

import { OrbitControls } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import type { SimScene } from "./room";

/** Part of the view the stage may fill (1 = touching the edges). */
const FILL = 0.94;
const MIN_FOV = 5;
const MAX_FOV = 100;
/** The camera never comes closer to a wall, floor or ceiling than this. */
const WALL_GAP = 0.25;
/**
 * How far the viewer can orbit sideways and below the target, in radians. Sideways almost to the side
 * walls (about 80 degrees), so the drawing can be seen from the side, not only straight on.
 */
const ORBIT_SIDEWAYS = Math.PI / 2 - 0.15;
const ORBIT_BELOW = 0.12;
/** Room around the drawing board when the camera looks at it from a side wall, in meters. */
const BOARD_MARGIN = 0.5;

const scratch = new Vector3();

/** Smallest vertical field of view (a telephoto lens) that keeps the whole stage in view, for any aspect ratio. */
function fitFov(camera: PerspectiveCamera, stage: Vector3[]) {
  camera.updateMatrixWorld();
  const fits = (fov: number) => {
    camera.fov = fov;
    camera.updateProjectionMatrix();
    return stage.every((p) => {
      scratch.copy(p).project(camera);
      return scratch.z < 1 && Math.abs(scratch.x) <= FILL && Math.abs(scratch.y) <= FILL;
    });
  };
  let narrow = MIN_FOV;
  let wide = MAX_FOV;
  for (let i = 0; i < 24; i++) {
    const middle = (narrow + wide) / 2;
    if (fits(middle)) wide = middle;
    else narrow = middle;
  }
  fits(wide);
}

/**
 * The camera stands far away at the front of the room, where the audience
 * is, and looks at the stage at the back: the board and the swarm. Like a
 * telephoto lens, it picks the narrowest view that still shows the whole back
 * of the room, so the drawing is big and clear on any screen (on resize,
 * never per frame). With `interactive`, the viewer can look around and zoom,
 * but never through a wall.
 */
export function RoomCamera({ interactive, scene }: { interactive: boolean; scene: SimScene }) {
  const get = useThree((state) => state.get);
  const stage = useMemo(() => scene.stagePoints.map((p) => new Vector3(...p)), [scene]);
  // The drawing board with a margin: from the side the whole flight zone would make the drawing tiny.
  const board = useMemo(() => {
    const { min, size } = scene.stage.board;
    const xs = [min[0] - BOARD_MARGIN, min[0] + size + BOARD_MARGIN];
    const ys = [min[1] - BOARD_MARGIN, min[1] + size + BOARD_MARGIN];
    return xs.flatMap((x) => ys.map((y) => new Vector3(...scene.toScene([x, y, min[2]]))));
  }, [scene]);
  const { cameraStart, cameraTarget } = scene;
  const room = scene.stage.room;
  const width = useThree((state) => state.size.width);
  const height = useThree((state) => state.size.height);
  /** The telephoto view from the front (fitFov at the start position); a zoom keeps it. */
  const frontFov = useRef(0);

  useLayoutEffect(() => {
    // Without controls nothing aims the camera: look at the stage from the start position.
    const camera = get().camera;
    camera.position.set(...cameraStart);
    camera.lookAt(...cameraTarget);
  }, [get, cameraStart, cameraTarget]);

  useLayoutEffect(() => {
    const camera = get().camera as PerspectiveCamera;
    if (!camera.isPerspectiveCamera || width === 0 || height === 0) return;
    camera.aspect = width / height;
    // Fit from the start position, then put the camera back where the viewer left it.
    const viewer = camera.position.clone();
    camera.position.set(...cameraStart);
    camera.lookAt(...cameraTarget);
    fitFov(camera, stage);
    frontFov.current = camera.fov;
    camera.position.copy(viewer);
    camera.lookAt(...cameraTarget);
  }, [get, width, height, stage, cameraStart, cameraTarget]);

  if (!interactive) return null;

  return (
    <OrbitControls
      makeDefault
      target={cameraTarget}
      enablePan={false}
      minDistance={1}
      maxDistance={room.depth}
      // Orbit far to both sides and from above, always looking at the stage; the walls stop the camera
      // (onChange), so a wide turn from far away ends against a side wall, still inside the room.
      minAzimuthAngle={-ORBIT_SIDEWAYS}
      maxAzimuthAngle={ORBIT_SIDEWAYS}
      maxPolarAngle={Math.PI / 2 + ORBIT_BELOW}
      onChange={(event) => {
        // Keep the camera inside the room: orbiting or zooming stops at the walls.
        const camera = event?.target.object as PerspectiveCamera | undefined;
        if (!camera) return;
        const { position } = camera;
        const before = position.clone();
        position.x = MathUtils.clamp(position.x, -room.width / 2 + WALL_GAP, room.width / 2 - WALL_GAP);
        position.y = MathUtils.clamp(position.y, WALL_GAP, room.height - WALL_GAP);
        position.z = MathUtils.clamp(position.z, -room.depth / 2 + WALL_GAP, room.depth / 2 - WALL_GAP);
        // Against a wall (a wide turn) the camera is close to the drawing: a wider view keeps the whole
        // board in sight. Away from the walls the telephoto view of the front comes back, so zooming still works.
        if (!position.equals(before)) {
          camera.lookAt(...cameraTarget);
          fitFov(camera, board);
        } else if (frontFov.current > 0 && camera.fov !== frontFov.current) {
          camera.fov = frontFov.current;
          camera.updateProjectionMatrix();
        }
      }}
    />
  );
}
