"use client";

import { OrbitControls } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo } from "react";
import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import type { SimScene } from "./room";

/** Part of the view the stage may fill (1 = touching the edges). */
const FILL = 0.94;
const MIN_FOV = 5;
const MAX_FOV = 100;
/** The camera never comes closer to a wall, floor or ceiling than this. */
const WALL_GAP = 0.25;
/** How far the viewer can orbit sideways and below the target, in radians. */
const ORBIT_SIDEWAYS = 0.2;
const ORBIT_BELOW = 0.12;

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
  const { cameraStart, cameraTarget } = scene;
  const room = scene.stage.room;
  const width = useThree((state) => state.size.width);
  const height = useThree((state) => state.size.height);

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
    fitFov(camera, stage);
  }, [get, width, height, stage, cameraStart]);

  if (!interactive) return null;

  return (
    <OrbitControls
      makeDefault
      target={cameraTarget}
      enablePan={false}
      minDistance={1}
      maxDistance={room.depth}
      // From far away a small turn is a big step: these limits keep the camera between the
      // furniture along the side walls and above the desks, looking at the stage.
      minAzimuthAngle={-ORBIT_SIDEWAYS}
      maxAzimuthAngle={ORBIT_SIDEWAYS}
      maxPolarAngle={Math.PI / 2 + ORBIT_BELOW}
      onChange={(event) => {
        // Keep the camera inside the room: orbiting or zooming stops at the walls.
        const position = event?.target.object.position;
        if (!position) return;
        position.x = MathUtils.clamp(position.x, -room.width / 2 + WALL_GAP, room.width / 2 - WALL_GAP);
        position.y = MathUtils.clamp(position.y, WALL_GAP, room.height - WALL_GAP);
        position.z = MathUtils.clamp(position.z, -room.depth / 2 + WALL_GAP, room.depth / 2 - WALL_GAP);
      }}
    />
  );
}
