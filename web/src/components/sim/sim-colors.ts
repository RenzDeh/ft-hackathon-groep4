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
} as const;

export type SimColors = Record<keyof typeof ROOM_TOKENS | keyof typeof SPACE_TOKENS, string>;

function read(style: CSSStyleDeclaration, tokens: Record<string, string>, into: Record<string, string>) {
  for (const [key, variable] of Object.entries(tokens)) {
    const value = style.getPropertyValue(variable).trim();
    if (!value) return false;
    into[key] = value;
  }
  return true;
}

/**
 * Reads the sim's colors from the CSS variables. Returns null when a token is
 * missing, so the sim can say so instead of drawing with made-up colors.
 * Browser only.
 */
export function readSimColors(): SimColors | null {
  const colors: Record<string, string> = {};
  if (!read(getComputedStyle(document.documentElement), SPACE_TOKENS, colors)) return null;

  // Day theme values: read them from a hidden probe with data-theme="light".
  const probe = document.createElement("div");
  probe.dataset.theme = "light";
  probe.hidden = true;
  document.body.appendChild(probe);
  const ok = read(getComputedStyle(probe), ROOM_TOKENS, colors);
  probe.remove();

  return ok ? (colors as SimColors) : null;
}
