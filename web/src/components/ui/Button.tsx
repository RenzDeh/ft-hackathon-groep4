import type { ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "cyan" | "pink";
type ButtonSize = "md" | "lg";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
};

const variants: Record<ButtonVariant, string> = {
  primary: "bg-primary text-ink",
  secondary: "bg-paper text-ink",
  ghost: "bg-transparent text-on-sky border-transparent shadow-none enabled:hover:bg-sky-raised",
  danger: "bg-danger text-ink",
  cyan: "bg-cyan text-ink",
  pink: "bg-pink text-ink",
};

const sizes: Record<ButtonSize, string> = {
  md: "min-h-tap-min px-6 text-[18px] leading-6",
  lg: "min-h-tap-lg px-8 text-[24px] leading-7",
};

export const buttonClasses = ({
  variant = "secondary",
  size = "md",
  block = false,
}: { variant?: ButtonVariant; size?: ButtonSize; block?: boolean } = {}) =>
  cn(
    "inline-flex items-center justify-center gap-2 rounded-md border-3 border-ink font-display tracking-[0.02em] select-none cursor-pointer",
    "shadow-chunky transition-[transform,box-shadow,filter] duration-100 ease-out",
    "hover:-translate-y-0.5 hover:shadow-chunky-lg hover:brightness-105",
    "active:translate-y-[5px] active:shadow-none",
    "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:shadow-chunky disabled:active:translate-y-0 disabled:active:shadow-chunky",
    variants[variant],
    variant === "ghost" && "border-transparent shadow-none hover:shadow-none active:translate-y-0",
    sizes[size],
    block && "w-full",
  );

export function Button({
  variant = "secondary",
  size = "md",
  block = false,
  type = "button",
  className,
  ...props
}: ButtonProps) {
  return <button type={type} className={cn(buttonClasses({ variant, size, block }), className)} {...props} />;
}
