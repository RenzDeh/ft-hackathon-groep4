/**
 * Design tokens the sim draws with. They come from globals.css, never from
 * hard-coded values.
 *
 * The room is a bright classroom, so it takes the neutrals and status colors
 * of the Day theme (wood, leaves, glass); the lively furniture takes the
 * stroke colors of the drawing palette; the drones keep their swarm colors.
 */
const ROOM_TOKENS = {
  wall: "--surface",
  floor: "--surface-sunken",
  white: "--surface-raised",
  grid: "--line",
  detail: "--line-strong",
  dark: "--ink-muted",
  ink: "--ink",
  wood: "--warning",
  woodLight: "--warning-soft",
  leaf: "--brand-ink",
  glass: "--success-soft",
  blue: "--success",
} as const;

const SPACE_TOKENS = {
  canvas: "--canvas",
  virtual: "--accent",
  real: "--brand",
  yellow: "--stroke-yellow",
  orange: "--stroke-orange",
  pink: "--stroke-pink",
  violet: "--stroke-violet",
  lime: "--stroke-lime",
  cyan: "--stroke-cyan",
  red: "--stroke-red",
  ledWhite: "--stroke-white",
} as const;

export type SimColors = Record<keyof typeof ROOM_TOKENS | keyof typeof SPACE_TOKENS, string>;

/** The eight LED colours of a drone: the `stroke-*` tokens. A line on the phone becomes the nearest one. */
export function ledPalette(colors: SimColors): string[] {
  return [colors.ledWhite, colors.lime, colors.cyan, colors.yellow, colors.orange, colors.pink, colors.violet, colors.red];
}

function read(style: CSSStyleDeclaration, tokens: Record<string, string>, into: Record<string, string>) {
  for (const [key, variable] of Object.entries(tokens)) {
    const value = style.getPropertyValue(variable).trim();
    if (!value) return false;
    into[key] = value;
  }
  return true;
}

/**
 * Reads the sim's colors from the CSS variables of the admin theme (the sim
 * keeps the admin's design system, also inside the host screen). Returns null
 * when a token is missing, so the sim can say so instead of drawing with
 * made-up colors. Browser only.
 */
export function readSimColors(): SimColors | null {
  // A hidden probe in the admin theme, with a Day child for the room.
  const probe = document.createElement("div");
  probe.dataset.theme = "admin";
  probe.hidden = true;
  const day = document.createElement("div");
  day.dataset.theme = "light";
  probe.appendChild(day);
  document.body.appendChild(probe);

  const colors: Record<string, string> = {};
  const ok = read(getComputedStyle(probe), SPACE_TOKENS, colors) && read(getComputedStyle(day), ROOM_TOKENS, colors);
  probe.remove();

  return ok ? (colors as SimColors) : null;
}
