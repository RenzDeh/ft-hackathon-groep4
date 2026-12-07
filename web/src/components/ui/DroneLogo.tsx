import { cn } from "./cn";

const STAR_POINTS = (() => {
  const corners = Array.from({ length: 10 }, (_, i) => {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? 46 : 20;
    return { x: 60 + Math.cos(angle) * radius, y: 56 + Math.sin(angle) * radius };
  });
  const points: { x: number; y: number }[] = [];
  const perEdge = 3;
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length];
    for (let step = 0; step < perEdge; step++) {
      const t = step / perEdge;
      points.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  });
  return points;
})();

const LED = ["fill-yellow", "fill-pink", "fill-cyan", "fill-lime"];

export function SwarmStar({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 112" className={cn("overflow-visible", className)} aria-hidden>
      {STAR_POINTS.map((point, i) => (
        <circle
          key={i}
          cx={point.x}
          cy={point.y}
          r="4.5"
          className={cn("animate-light-up", LED[i % LED.length])}
          style={{ animationDelay: `${i * 0.08}s`, transformBox: "fill-box", transformOrigin: "center" }}
        />
      ))}
    </svg>
  );
}

const WORDS = [
  { text: "Drone", fill: "text-yellow" },
  { text: "Draw", fill: "text-on-sky" },
];

export function DroneLogo({ size = "lg", className }: { size?: "md" | "lg"; className?: string }) {
  let index = 0;
  return (
    <h1
      aria-label="Drone Draw"
      className={cn(
        "flex flex-wrap items-end gap-x-4 font-display leading-[0.9] [paint-order:stroke_fill] [-webkit-text-stroke:10px_var(--ink)]",
        size === "lg" ? "text-[64px] sm:text-[104px]" : "text-[44px] sm:text-[56px]",
        className,
      )}
    >
      {WORDS.map((word, w) => (
        <span key={word.text} aria-hidden className={cn("inline-flex", word.fill, w === 1 && "-rotate-2")}>
          {word.text.split("").map((letter) => {
            const delay = index++ * 60;
            return (
              <span
                key={`${letter}-${delay}`}
                className="inline-block animate-pop-in [text-shadow:0_6px_0_var(--ink)]"
                style={{ animationDelay: `${delay}ms` }}
              >
                {letter}
              </span>
            );
          })}
        </span>
      ))}
    </h1>
  );
}
