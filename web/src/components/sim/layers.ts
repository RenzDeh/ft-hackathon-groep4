/** Parts of the sim the viewer can show or hide in the View menu. */
export const SIM_LAYERS = {
  labels: "Drone labels",
  geofence: "Geofence (flight zone)",
  board: "Drawing board",
  sizes: "Sizes on the walls",
  grid: "Floor grid",
  furniture: "Furniture",
  standbyPad: "Standby pad",
} as const;

export type SimLayer = keyof typeof SIM_LAYERS;
export type SimLayers = Record<SimLayer, boolean>;

/** Everything visible: how the sim starts. */
export const ALL_LAYERS: SimLayers = {
  labels: true,
  geofence: true,
  board: true,
  sizes: true,
  grid: true,
  furniture: true,
  standbyPad: true,
};
