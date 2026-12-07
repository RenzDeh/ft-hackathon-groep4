const COLORS = ["var(--yellow)", "var(--pink)", "var(--cyan)", "var(--lime)", "var(--violet)", "var(--stroke-white)"];

function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const random = seeded(42);
const LIGHTS = Array.from({ length: 48 }, (_, i) => {
  const size = 2 + Math.round(random() * 4);
  return {
    id: i,
    left: random() * 100,
    top: random() * 100,
    size,
    color: COLORS[Math.floor(random() * COLORS.length)],
    delay: -random() * 6,
    duration: 2.5 + random() * 4,
    floats: size >= 5,
  };
});

export function SkyBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {LIGHTS.map((light) => (
        <span
          key={light.id}
          className={light.floats ? "absolute animate-float" : "absolute"}
          style={{
            left: `${light.left}%`,
            top: `${light.top}%`,
            animationDelay: `${light.delay}s`,
            animationDuration: `${light.duration * 2}s`,
          }}
        >
          <span
            className="block animate-twinkle rounded-pill"
            style={{
              width: light.size,
              height: light.size,
              background: light.color,
              boxShadow: light.size >= 4 ? `0 0 ${light.size * 3}px ${light.color}` : undefined,
              animationDelay: `${light.delay}s`,
              animationDuration: `${light.duration}s`,
            }}
          />
        </span>
      ))}
    </div>
  );
}
