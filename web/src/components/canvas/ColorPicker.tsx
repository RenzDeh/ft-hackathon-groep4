import { cn } from "@/components/ui/cn";
import { STROKE_COLORS } from "./draw";

/** The 8 drawing colors in a paper pill under the canvas. Every color is also a drone LED color. */
export function ColorPicker({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (hex: string) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label="Drawing color"
      className={cn(
        "flex items-center justify-between gap-1.5 rounded-pill border-3 border-ink bg-paper px-2 py-1.5 shadow-chunky-sm sm:gap-2.5 sm:px-3",
        className,
      )}
    >
      {STROKE_COLORS.map((color) => {
        const selected = color.hex === value;
        return (
          <button
            key={color.hex}
            type="button"
            aria-label={color.name}
            aria-pressed={selected}
            onClick={() => onChange(color.hex)}
            className={cn(
              "size-9 shrink-0 cursor-pointer rounded-pill border-3 border-ink transition-transform duration-100 sm:size-tap-min",
              "hover:-translate-y-0.5 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus",
              selected && "-translate-y-1 scale-110 shadow-[0_0_0_3px_var(--paper),0_0_0_6px_var(--ink)]",
            )}
            style={{ background: color.hex }}
          />
        );
      })}
    </div>
  );
}
