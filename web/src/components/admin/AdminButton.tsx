import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/components/ui/cn";

/*
 * The button of the admin theme: the first Drone Games design system, as
 * agreed in the team (the shared ui/Button follows the Arcade style of the game).
 */

type AdminButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type AdminButtonSize = "md" | "lg";

type AdminButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: AdminButtonVariant;
  size?: AdminButtonSize;
  block?: boolean;
};

const variants: Record<AdminButtonVariant, string> = {
  primary: "bg-brand text-on-brand border-transparent",
  secondary: "bg-surface-raised text-ink border-line-strong",
  ghost: "bg-transparent text-ink border-transparent enabled:hover:bg-surface-raised",
  danger: "bg-danger-soft text-danger border-danger",
};

const sizes: Record<AdminButtonSize, string> = {
  md: "min-h-tap-min px-6 text-label",
  lg: "min-h-tap-lg px-8 text-[18px] leading-6 font-semibold",
};

export function AdminButton({
  variant = "secondary",
  size = "md",
  block = false,
  type = "button",
  className,
  ...props
}: AdminButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-md border cursor-pointer select-none",
        "transition-[transform,background-color] duration-120 ease-out enabled:active:scale-[0.97]",
        "motion-reduce:transition-none motion-reduce:enabled:active:scale-100",
        "disabled:cursor-not-allowed disabled:opacity-45",
        variants[variant],
        sizes[size],
        block && "w-full",
        className,
      )}
      {...props}
    />
  );
}
