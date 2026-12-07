import type { ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "md" | "lg";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
};

const variants: Record<ButtonVariant, string> = {
  primary: "bg-brand text-on-brand border-transparent",
  secondary: "bg-surface-raised text-ink border-line-strong",
  ghost: "bg-transparent text-ink border-transparent enabled:hover:bg-surface-raised",
  danger: "bg-danger-soft text-danger border-danger",
};

const sizes: Record<ButtonSize, string> = {
  md: "min-h-tap-min px-6 text-label",
  lg: "min-h-tap-lg px-8 text-[18px] leading-6 font-semibold",
};

export function Button({
  variant = "secondary",
  size = "md",
  block = false,
  type = "button",
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-md border font-sans cursor-pointer select-none",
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
