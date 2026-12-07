"use client";

import { useEffect, type ReactNode } from "react";
import { AdminButton } from "@/components/admin/AdminButton";
import { cn } from "@/components/ui/cn";
import { SIM_LAYERS, type SimLayer, type SimLayers } from "./layers";

type SimToolbarProps = {
  host: boolean;
  droneCount: number;
  virtualCount: number;
  realCount: number;
  /** Drones in the air: flying out, holding their point or flying back. */
  flyingCount: number;
  crashedCount: number;
  /** On the floor in the room after land() or an emergency stop. */
  landedCount: number;
  /** Show how to move the camera. */
  interactive: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  panelId: string;
  /** Extra buttons before Settings, e.g. the demo controls of the preview. */
  actions?: ReactNode;
};

/**
 * The strip above the 3D view: what is in the room, and the button that opens
 * the settings panel. It never covers the sim.
 */
export function SimToolbar({
  host,
  droneCount,
  virtualCount,
  realCount,
  flyingCount,
  crashedCount,
  landedCount,
  interactive,
  open,
  onOpenChange,
  panelId,
  actions,
}: SimToolbarProps) {
  const dot = host ? "size-4" : "size-3";

  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open, onOpenChange]);

  return (
    // relative z-10: a dropdown of `actions` opens under the toolbar, over the 3D view.
    // On a narrow screen the buttons wrap to a second row, so the counts keep their room.
    <div className="relative z-10 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-surface-raised py-2 pr-2 pl-4 text-ink">
      <ul
        className={cn(
          "flex min-w-44 flex-1 flex-wrap items-center gap-x-4 gap-y-1",
          host ? "text-body-lg" : "text-label",
        )}
      >
        <li className="text-ink-muted">
          {flyingCount > 0 ? (
            <>
              <span className="font-mono text-ink tabular-nums">{flyingCount}</span> of {droneCount} drones flying
            </>
          ) : (
            `${droneCount - crashedCount - landedCount} drones on standby`
          )}
        </li>
        {landedCount > 0 && (
          <li className="text-ink-muted">
            Landed <span className="font-mono text-ink">{landedCount}</span>
          </li>
        )}
        <li className="flex items-center gap-2">
          <span className={cn(dot, "shrink-0 rounded-pill bg-accent")} />
          Virtual <span className="font-mono text-ink-muted">{virtualCount}</span>
        </li>
        <li className="flex items-center gap-2">
          <span className={cn(dot, "shrink-0 rounded-pill bg-brand")} />
          Real <span className="font-mono text-ink-muted">{realCount}</span>
        </li>
        {crashedCount > 0 && (
          <li className="flex items-center gap-2 text-danger">
            <span className={cn(dot, "shrink-0 rounded-pill bg-danger")} />
            Crashed <span className="font-mono">{crashedCount}</span>
          </li>
        )}
      </ul>
      {interactive && (
        <p className={cn("hidden shrink-0 text-ink-muted @3xl:block", host ? "text-body-lg" : "text-body")}>
          Drag to orbit · scroll or pinch to zoom
        </p>
      )}
      <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-1">
        {actions}
        <AdminButton
          variant={open ? "secondary" : "ghost"}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => onOpenChange(!open)}
          className={cn("shrink-0", host && "text-body-lg")}
        >
          {open ? "Close settings" : "Settings"}
        </AdminButton>
      </div>
    </div>
  );
}

type SimSettingsPanelProps = {
  id: string;
  host: boolean;
  roomSize: string;
  geofenceSize: string;
  layers: SimLayers;
  onLayerChange: (layer: SimLayer, visible: boolean) => void;
};

/**
 * The settings panel: it slides over the right side of the 3D view (over all
 * of it on a narrow screen), so the view keeps its size. Switches to show or
 * hide parts of the room, grouped by what they are, and the sizes.
 */
export function SimSettingsPanel({ id, host, roomSize, geofenceSize, layers, onLayerChange }: SimSettingsPanelProps) {
  const text = host ? "text-body-lg" : "text-label";
  const layerSwitch = (layer: SimLayer, sample?: ReactNode) => (
    <LayerSwitch
      key={layer}
      label={SIM_LAYERS[layer]}
      sample={sample}
      checked={layers[layer]}
      onChange={(visible) => onLayerChange(layer, visible)}
      text={text}
    />
  );

  return (
    <section
      id={id}
      aria-label="Sim settings"
      className={cn(
        "absolute inset-y-0 right-0 flex w-full flex-col gap-5 overflow-y-auto border-l border-line bg-surface-raised text-ink shadow-raised",
        host ? "max-w-md p-6" : "max-w-sm p-4 @2xl:p-6",
      )}
    >
      <MenuSection title="Swarm">{layerSwitch("labels")}</MenuSection>

      <MenuSection title="Lines and sizes">
        {layerSwitch("geofence", <span className="w-5 shrink-0 border-t-2 border-dashed border-line-strong" />)}
        {layerSwitch("board", <span className="w-5 shrink-0 border-t-2 border-ink-muted" />)}
        {layerSwitch("sizes")}
        {layerSwitch("grid")}
      </MenuSection>

      <MenuSection title="Room">
        {layerSwitch("furniture")}
        {layerSwitch("standbyPad")}
        <dl
          className={cn(
            "grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 pt-2 font-mono",
            host ? "text-body-lg" : "text-code",
          )}
        >
          <dt className="text-ink-muted">Room</dt>
          <dd>{roomSize}</dd>
          <dt className="text-ink-muted">Geofence</dt>
          <dd>{geofenceSize}</dd>
        </dl>
      </MenuSection>
    </section>
  );
}

function MenuSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col">
      <h3 className="pb-2 text-caption text-ink-muted uppercase">{title}</h3>
      {children}
    </div>
  );
}

/** A row with a switch: the state is also written out (On / Off), never color alone. */
function LayerSwitch({
  label,
  sample,
  checked,
  onChange,
  text,
}: {
  label: string;
  sample?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  text: string;
}) {
  return (
    <label className={cn("flex min-h-tap-min cursor-pointer items-center gap-3 border-t border-line", text)}>
      {sample}
      <span className="flex-1">{label}</span>
      <span className="w-7 text-right font-mono text-caption text-ink-muted">{checked ? "On" : "Off"}</span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className={cn(
          "relative h-7 w-12 shrink-0 rounded-pill border border-line-strong bg-surface-sunken",
          "transition-colors duration-120 ease-out motion-reduce:transition-none",
          "peer-checked:border-transparent peer-checked:bg-brand",
          "peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus",
          "after:absolute after:top-1 after:left-1 after:size-[18px] after:rounded-pill after:bg-ink-muted",
          "after:transition-transform after:duration-120 after:ease-out motion-reduce:after:transition-none",
          "peer-checked:after:translate-x-5 peer-checked:after:bg-on-brand",
        )}
      />
    </label>
  );
}
