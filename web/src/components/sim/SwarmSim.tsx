"use client";

import { Canvas } from "@react-three/fiber";
import {
  Suspense,
  use,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { browser } from "react-dom";
import { Vector3 } from "three";
import { createSwarm, type DroneLogInput, type SwarmDrone } from "@/lib/drone";
import { DEFAULT_STAGE, type Stage } from "@/lib/swarm";
import type { Drone, Stroke } from "@/lib/types";
import { adminFonts } from "@/components/admin/fonts";
import { cn } from "@/components/ui/cn";
import { DroneSwarm, type SwarmCounts } from "./DroneSwarm";
import { LoopTrail } from "./LoopTrail";
import { FlightController, type DroneMark } from "./flight";
import { type SimLayers } from "./layers";
import { useStoredLayers } from "./useStoredLayers";
import { ProjectedLabels } from "./ProjectedLabels";
import { RoomCamera } from "./RoomCamera";
import { boxSize, sceneOf, type SimScene } from "./room";
import { ledPalette, readSimColors } from "./sim-colors";
import { SimToolbar, SimSettingsPanel } from "./SimMenu";
import { SimRoom } from "./SimRoom";

/** Width × depth, height: the way people read a room. Rounded to 0.1 m. */
const metres = ([x, y, z]: readonly number[]) => {
  const m = (n: number) => Math.round(n * 10) / 10;
  return `${m(x)} × ${m(z)} m, ${m(y)} m high`;
};
/** The sizes of a stage in words, for the settings panel and the screen reader. */
function stageSizes(stage: Stage) {
  const { room, geofence, board } = stage;
  const outdoor = stage.area === "outdoor";
  const m = (n: number) => Math.round(n * 10) / 10;
  const areaLabel = outdoor ? "Outdoor" : "Indoor";
  // Outdoors there is no ceiling: only the ground the sim shows.
  const roomSize = outdoor ? `${m(room.width)} × ${m(room.depth)} m` : metres([room.width, room.height, room.depth]);
  const geofenceSize = metres(boxSize(geofence.min, geofence.max));
  const boardSize = `${m(board.size)} × ${m(board.size)} m, ${stage.droneCount} drones`;
  return {
    areaLabel,
    roomSize,
    geofenceSize,
    boardSize,
    summary: `${areaLabel}, ${outdoor ? "field" : "room"} ${roomSize} · geofence ${geofenceSize} · board ${boardSize}`,
  };
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
function useReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
}

export type SwarmSimProps = {
  /** The drones of the chosen swarm. Virtual drones are cyan (`accent`), the real one lime (`brand`) with a LIVE label. */
  drones: Drone[];
  /**
   * The drones as live objects (`createSwarm` in `lib/drone.ts`), same order as `drones`. Pass them to send
   * the commands of a real drone to the bridge (`createSwarm(rows, { send })`), apply telemetry or crash a
   * drone from outside. Default: the sim makes its own, without a connection.
   */
  swarm?: SwarmDrone[];
  /**
   * The drawing the drones fly, in canvas coordinates (0..1): pass the finished strokes. The drones leave
   * standby one by one in the colour of their line. Empty (at `round_end`): everyone flies back to standby.
   */
  strokes?: Stroke[];
  /**
   * Repeat mode: the drones fly `strokes` as a loop, over and over, with a fading trail behind them
   * (`planLoop` in lib/swarm.ts). Default: they hold the points of the drawing.
   */
  loop?: boolean;
  /**
   * Where the drones fly (`stageFor` in lib/swarm.ts): indoor with the host's ceiling, or outdoor, and the board
   * for the game's drone count. Make the swarm with the same stage (`createSwarm(rows, { stage })`). Default: the classroom.
   */
  stage?: Stage;
  /** Changes on every new turn: drones still flying home are on their standby spot at once. */
  turn?: string;
  /** A takeover or a point without a reserve, as a drone_logs row: pass `writeDroneLog` from `lib/drone.ts` for the operator tab. */
  onLog?: (entry: DroneLogInput) => void;
  /** `host` sizes the toolbar and settings for a projector, `admin` for a work screen. */
  variant?: "host" | "admin";
  /**
   * `light`: the HTML around the 3D view (toolbar, panels) follows the light admin pages. Default `dark`,
   * the console look of the host screen. The 3D room and the drones look the same in both.
   */
  skin?: "dark" | "light";
  /** Show the toolbar above the 3D view: the counts, and the settings panel with sizes and switches for the lines. */
  menu?: boolean;
  /** Let the viewer orbit and zoom the camera. */
  interactive?: boolean;
  /** Extra controls in the toolbar, before Settings (only with `menu`). */
  toolbarActions?: ReactNode;
  className?: string;
};

/**
 * The 3D sim: a fixed virtual room with a geofence and a standby pad, and the
 * drones of a swarm that fly the drawing. It has no game logic of its own and
 * fills the box its parent gives it, so the host screen decides the size.
 */
export function SwarmSim({
  drones,
  swarm: givenSwarm,
  strokes,
  loop = false,
  stage = DEFAULT_STAGE,
  turn,
  onLog,
  variant = "admin",
  skin = "dark",
  menu = true,
  interactive = true,
  toolbarActions,
  className = "",
}: SwarmSimProps) {
  const ownSwarm = useMemo(() => (givenSwarm ? null : createSwarm(drones, { stage })), [givenSwarm, drones, stage]);
  const swarm = givenSwarm ?? ownSwarm ?? [];
  const scene = useMemo(() => sceneOf(stage, swarm.length), [stage, swarm.length]);
  const sizes = useMemo(() => stageSizes(stage), [stage]);

  const realCount = drones.filter((d) => d.type === "real").length;
  const virtualCount = drones.length - realCount;
  const [counts, setCounts] = useState<SwarmCounts>({ flying: 0, crashed: 0, landed: 0 });
  const parked = drones.length - counts.crashed - counts.landed;
  const state =
    counts.flying > 0
      ? `${counts.flying} of ${drones.length} drones flying`
      : `${parked} drones on standby${counts.landed > 0 ? `, ${counts.landed} landed in the room` : ""}`;
  const crashed = counts.crashed > 0 ? `, ${counts.crashed} crashed` : "";
  const summary = `${state}${crashed}: ${virtualCount} virtual, ${realCount} real. ${sizes.summary}`;
  // Kept in localStorage per variant, so the View settings survive a reload.
  const [layers, setLayer] = useStoredLayers(variant);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const panelId = useId();
  const host = variant === "host";

  return (
    // Toolbar on top; the settings panel opens over the 3D view, so the view keeps its size.
    // data-theme="admin": the sim keeps the admin's design system, also inside the host screen.
    <div
      data-theme="admin"
      data-skin={skin === "light" ? "light" : undefined}
      className={`${adminFonts} @container flex h-full min-h-0 w-full flex-col overflow-hidden bg-canvas text-ink ${className}`}
    >
      {menu && (
        <SimToolbar
          host={host}
          droneCount={drones.length}
          virtualCount={virtualCount}
          realCount={realCount}
          flyingCount={counts.flying}
          crashedCount={counts.crashed}
          landedCount={counts.landed}
          interactive={interactive}
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          panelId={panelId}
          actions={toolbarActions}
        />
      )}

      <div className="relative min-h-0 flex-1">
        <div role="img" aria-label={`3D view of the room. ${summary}.`} className="absolute inset-0">
          <Suspense fallback={<SimNotice variant={variant}>Loading the 3D view</SimNotice>}>
            <SimCanvas
              swarm={swarm}
              swarmId={drones[0]?.swarm_id ?? ""}
              strokes={strokes}
              loop={loop}
              scene={scene}
              turn={turn}
              onLog={onLog}
              onCounts={setCounts}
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
            areaLabel={sizes.areaLabel}
            roomSize={sizes.roomSize}
            geofenceSize={sizes.geofenceSize}
            boardSize={sizes.boardSize}
            layers={layers}
            onLayerChange={setLayer}
          />
        )}
      </div>
    </div>
  );
}

const MARK_TEXT: Record<DroneMark, string> = { live: "Live", crashed: "Crashed", reserve: "Reserve" };
const MARK_STYLE: Record<DroneMark, string> = {
  live: "border-line bg-surface-raised text-brand-ink",
  crashed: "border-danger bg-danger-soft text-danger",
  reserve: "border-line bg-surface-raised text-accent-ink",
};

function SimCanvas({
  swarm,
  swarmId,
  strokes,
  loop,
  scene,
  turn,
  onLog,
  onCounts,
  interactive,
  variant,
  layers,
}: Pick<SwarmSimProps, "strokes" | "onLog" | "variant" | "turn" | "loop"> & {
  scene: SimScene;
  swarm: SwarmDrone[];
  swarmId: string;
  onCounts: (counts: SwarmCounts) => void;
  interactive: boolean;
  layers: SimLayers;
}) {
  use(browser("The 3D sim needs WebGL and reads its colors from the page's CSS."));
  const [colors] = useState(readSimColors);
  const reducedMotion = useReducedMotion();
  const droneLabels = useRef<HTMLDivElement>(null);
  const droneAnchors = useRef<Vector3[]>([]);
  const host = variant === "host";

  const { stage } = scene;
  const room = stage.room;
  const controller = useMemo(
    () => colors && new FlightController(swarm, ledPalette(colors), swarmId, stage),
    [swarm, colors, swarmId, stage],
  );
  const [marksVersion, setMarksVersion] = useState(0);
  useEffect(
    () => controller?.subscribe({ onLog, onMarksChange: () => setMarksVersion((v) => v + 1) }),
    [controller, onLog],
  );

  // A new drawing: the drones fly it (repeat mode: as a loop). No drawing (end of the round): back to standby.
  useEffect(() => {
    if (!controller) return;
    if (!strokes || strokes.length === 0) controller.standby(performance.now());
    else if (loop) controller.flyLoop(strokes, performance.now());
    else controller.fly(strokes, performance.now());
  }, [controller, strokes, loop]);

  // The next turn: whoever is still on the way home is parked at once (not on the first render).
  const shownTurn = useRef(turn);
  useEffect(() => {
    if (shownTurn.current === turn) return;
    shownTurn.current = turn;
    controller?.newTurn();
  }, [controller, turn]);

  // marksVersion: the controller says when the labels change (crash, takeover, end of round).
  const marks = useMemo(() => (marksVersion >= 0 && controller ? controller.marks() : []), [controller, marksVersion]);
  const labelIds = useMemo(() => marks.map((m) => m.id), [marks]);
  const names = useMemo(() => new Map(swarm.map((d) => [d.id, d.name])), [swarm]);

  if (!colors || !controller) {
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
        camera={{ position: scene.cameraStart, fov: 55, near: 0.1, far: Math.max(200, room.depth * 4) }}
        gl={{ antialias: true }}
      >
        <color attach="background" args={[colors.canvas]} />
        <hemisphereLight args={[undefined, undefined, 1.6]} />
        <directionalLight
          position={[room.width * 0.2, Math.max(room.height, 10) * 2.5, room.depth * 0.3]}
          intensity={1.8}
          castShadow
          shadow-mapSize={[4096, 4096]}
          shadow-camera-far={Math.max(room.height, 10) * 5 + room.depth}
          shadow-bias={-0.0004}
          shadow-camera-left={-room.width}
          shadow-camera-right={room.width}
          shadow-camera-top={room.depth}
          shadow-camera-bottom={-room.depth}
        />

        <SimRoom colors={colors} scene={scene} layers={layers} />
        <DroneSwarm
          swarm={swarm}
          scene={scene}
          controller={controller}
          colors={colors}
          reducedMotion={reducedMotion}
          labelIds={labelIds}
          labelAnchorsRef={droneAnchors}
          onCounts={onCounts}
        />
        <LoopTrail swarm={swarm} scene={scene} controller={controller} colors={colors} />
        <ProjectedLabels anchors={droneAnchors} container={droneLabels} />

        {/* key: a new stage puts the camera back on its start, aimed at the new board. */}
        <RoomCamera key={`${stage.area}${room.width}${room.height}${room.depth}`} interactive={interactive} scene={scene} />
      </Canvas>

      {/* HTML labels on top of the 3D view; ProjectedLabels moves them every frame. Status in words, never color alone. */}
      <div
        ref={droneLabels}
        aria-hidden
        hidden={!layers.labels}
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {marks.map(({ id, mark }) => (
          <span
            key={id}
            style={{ visibility: "hidden" }}
            className={cn(
              "absolute top-0 left-0 rounded-xs border px-1.5 py-0.5 font-mono whitespace-nowrap uppercase will-change-transform",
              host ? "text-body-lg" : "text-mono-sm",
              MARK_STYLE[mark],
            )}
          >
            {MARK_TEXT[mark]} · {names.get(id)}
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
