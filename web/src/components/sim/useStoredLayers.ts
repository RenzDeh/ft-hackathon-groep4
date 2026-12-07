"use client";

import { useCallback, useSyncExternalStore } from "react";
import { ALL_LAYERS, SIM_LAYERS, type SimLayer, type SimLayers } from "./layers";

/*
 * The View settings of the sim (which layers show), kept in localStorage so they
 * survive a reload. One key per variant: the projector in the room and the admin
 * keep their own choice. Unknown or broken values fall back to ALL_LAYERS.
 */

const storageKey = (variant: string) => `dronedraw-sim-layers:${variant}`;
const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; layers: SimLayers }>();

function parse(raw: string | null): SimLayers {
  if (!raw) return ALL_LAYERS;
  try {
    const stored: unknown = JSON.parse(raw);
    if (typeof stored !== "object" || stored === null) return ALL_LAYERS;
    const layers = { ...ALL_LAYERS };
    for (const layer of Object.keys(SIM_LAYERS) as SimLayer[]) {
      const value = (stored as Record<string, unknown>)[layer];
      if (typeof value === "boolean") layers[layer] = value;
    }
    return layers;
  } catch {
    return ALL_LAYERS;
  }
}

function read(key: string): SimLayers {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    // Storage blocked (private mode): the defaults.
  }
  // The same object for the same text, so useSyncExternalStore does not render in a loop.
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.layers;
  const layers = parse(raw);
  cache.set(key, { raw, layers });
  return layers;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab changed them: follow.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function useStoredLayers(variant: string) {
  const key = storageKey(variant);
  const layers = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => ALL_LAYERS,
  );

  const setLayer = useCallback(
    (layer: SimLayer, visible: boolean) => {
      const next = { ...read(key), [layer]: visible };
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
      } catch {
        cache.set(key, { raw: null, layers: next });
      }
      for (const listener of listeners) listener();
    },
    [key],
  );

  return [layers, setLayer] as const;
}
