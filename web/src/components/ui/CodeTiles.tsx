import { cn } from "./cn";

export const TILE_COLORS = ["bg-yellow", "bg-pink", "bg-cyan", "bg-lime", "bg-orange"];

export function CodeTiles({ code, size = "lg", className }: { code: string; size?: "md" | "lg"; className?: string }) {
  return (
    <span aria-label={code.split("").join(" ")} role="img" className={cn("flex gap-2 sm:gap-3", className)}>
      {code.split("").map((char, i) => (
        <span
          key={`${i}-${char}`}
          aria-hidden
          className={cn(
            "grid animate-pop-in place-items-center rounded-md border-3 border-ink font-display leading-none text-ink shadow-chunky",
            TILE_COLORS[i % TILE_COLORS.length],
            i % 2 === 0 ? "-rotate-2" : "rotate-2",
            size === "lg"
              ? "h-16 w-12 text-[40px] min-[400px]:h-20 min-[400px]:w-16 min-[400px]:text-[52px] sm:h-28 sm:w-22 sm:text-[76px] xl:h-32 xl:w-26 xl:text-[92px]"
              : "h-16 w-13 text-[40px]",
          )}
          style={{ animationDelay: `${i * 70}ms` }}
        >
          {char}
        </span>
      ))}
    </span>
  );
}
