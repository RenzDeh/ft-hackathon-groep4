"use client";

import { Canvas } from "@react-three/fiber";
import { Suspense, use, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { browser } from "react-dom";
import { Vector3 } from "three";
import type { Drone, Vec3 } from "@/lib/types";
import { adminFonts } from "@/components/admin/fonts";
import { DroneSwarm } from "./DroneSwarm";
import { ALL_LAYERS, type SimLayers } from "./layers";
import { ProjectedLabels } from "./ProjectedLabels";
import { RoomCamera } from "./RoomCamera";
import { standbyPositions } from "@/lib/swarm";
import { boxSize, CAMERA_START_SCENE, GEOFENCE, ROOM } from "./room";
import { readSimColors } from "./sim-colors";
import { SimToolbar, SimSettingsPanel } from "./SimMenu";
import { SimRoom } from "./SimRoom";

/** Width × depth, height: the way people read a room. Rounded to 0.1 m. */
const metres = ([x, y, z]: readonly number[]) => {
  const m = (n: number) => Math.round(n * 10) / 10;
  return `${m(x)} × ${m(z)} m, ${m(y)} m high`;
};
const ROOM_SIZE = metres([ROOM.width, ROOM.height, ROOM.depth]);
const GEOFENCE_SIZE = metres(boxSize(GEOFENCE.min, GEOFENCE.max));
const SIZES = `Room ${ROOM_SIZE} · geofence ${GEOFENCE_SIZE}`;

export type SwarmSimProps = {
  /** The drones of the chosen swarm. Virtual drones are cyan (`accent`), the real one lime (`brand`) with a LIVE label. */
  drones: Drone[];
  /** Position per drone in room coordinates of `lib/swarm.ts` (y up, z = depth), same order as `drones`. Default: everyone on standby. */
  positions?: Vec3[];
  /** `host` sizes the toolbar and settings for a projector, `admin` for a work screen. */
  variant?: "host" | "admin";
  /** Show the toolbar above the 3D view: the counts, and the settings panel with sizes and switches for the lines. */
  menu?: boolean;
  /** Let the viewer orbit and zoom the camera. */
  interactive?: boolean;
  className?: string;
};

/**
 * The 3D sim: a fixed virtual room with a geofence and a standby pad, and the
 * drones of a swarm. It has no game logic of its own and fills the box its
 * parent gives it, so the host screen decides the size.
 */
export function SwarmSim({
  drones,
  positions,
  variant = "admin",
  menu = true,
  interactive = true,
  className = "",
}: SwarmSimProps) {
  const realCount = drones.filter((d) => d.type === "real").length;
  const virtualCount = drones.length - realCount;
  const summary = `${drones.length} drones on standby: ${virtualCount} virtual, ${realCount} real. ${SIZES}`;
  const [layers, setLayers] = useState<SimLayers>(ALL_LAYERS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const panelId = useId();
  const host = variant === "host";

  return (
    // Toolbar on top; the settings panel opens over the 3D view, so the view keeps its size.
    // data-theme="admin": the sim keeps the admin's design system, also inside the host screen.
    <div
      data-theme="admin"
      className={`${adminFonts} @container flex h-full min-h-0 w-full flex-col overflow-hidden bg-canvas text-ink ${className}`}
    >
      {menu && (
        <SimToolbar
          host={host}
          droneCount={drones.length}
          virtualCount={virtualCount}
          realCount={realCount}
          flying={positions !== undefined}
          interactive={interactive}
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          panelId={panelId}
        />
      )}

      <div className="relative min-h-0 flex-1">
        <div role="img" aria-label={`3D view of the room. ${summary}.`} className="absolute inset-0">
          <Suspense fallback={<SimNotice variant={variant}>Loading the 3D view</SimNotice>}>
            <SimCanvas
              drones={drones}
              positions={positions}
              interactive={interactive}
              variant={variant}
              layers={layers}
            />
          </Suspense>
        </div>

        {menu && settingsOpen && (
          <SimSettingsPanel
            id={panelId}
            host={host}
            roomSize={ROOM_SIZE}
            geofenceSize={GEOFENCE_SIZE}
            layers={layers}
            onLayerChange={(layer, visible) => setLayers((current) => ({ ...current, [layer]: visible }))}
          />
        )}
      </div>
    </div>
  );
}

function SimCanvas({
  drones,
  positions,
  interactive,
  variant,
  layers,
}: Pick<SwarmSimProps, "drones" | "positions" | "variant"> & { interactive: boolean; layers: SimLayers }) {
  use(browser("The 3D sim needs WebGL and reads its colors from the page's CSS."));
  const [colors] = useState(readSimColors);
  const standby = useMemo(() => standbyPositions(drones.length), [drones.length]);
  const droneLabels = useRef<HTMLDivElement>(null);
  const droneAnchors = useRef<Vector3[]>([]);
  const realDrones = drones.filter((d) => d.type === "real");
  const host = variant === "host";
  const pill = `absolute top-0 left-0 whitespace-nowrap rounded-pill border border-line bg-surface-raised px-2 py-0.5 font-mono will-change-transform ${host ? "text-body-lg" : "text-caption"}`;

  if (!colors) {
    return (
      <SimNotice variant={variant}>
        The design tokens are missing in globals.css, so the 3D view cannot be drawn.
      </SimNotice>
    );
  }

  return (
    <>
      <Canvas
        dpr={[1, 2]}
        shadows
        camera={{ position: CAMERA_START_SCENE, fov: 55, near: 0.1, far: 200 }}
        gl={{ antialias: true }}
      >
        <color attach="background" args={[colors.canvas]} />
        <hemisphereLight args={[undefined, undefined, 1.6]} />
        <directionalLight
          position={[ROOM.width * 0.2, ROOM.height * 2.5, ROOM.depth * 0.3]}
          intensity={1.8}
          castShadow
          shadow-mapSize={[4096, 4096]}
          shadow-camera-far={ROOM.height * 5}
          shadow-bias={-0.0004}
          shadow-camera-left={-ROOM.width}
          shadow-camera-right={ROOM.width}
          shadow-camera-top={ROOM.depth}
          shadow-camera-bottom={-ROOM.depth}
        />

        <SimRoom colors={colors} droneCount={drones.length} layers={layers} />
        <DroneSwarm drones={drones} positions={positions ?? standby} colors={colors} labelAnchorsRef={droneAnchors} />
        <ProjectedLabels anchors={droneAnchors} container={droneLabels} />

        <RoomCamera interactive={interactive} />
      </Canvas>

      {/* HTML labels on top of the 3D view; ProjectedLabels moves them every frame. */}
      <div
        ref={droneLabels}
        aria-hidden
        hidden={!layers.labels}
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {realDrones.map((drone) => (
          <span key={drone.id} style={{ visibility: "hidden" }} className={`${pill} text-brand-ink uppercase`}>
            Live · {drone.name}
          </span>
        ))}
      </div>
    </>
  );
}

function SimNotice({ variant, children }: { variant?: SwarmSimProps["variant"]; children: ReactNode }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center p-6 text-center">
      <p className={`max-w-prose text-ink-muted ${variant === "host" ? "text-body-lg" : "text-body"}`}>{children}</p>
    </div>
  );
}
