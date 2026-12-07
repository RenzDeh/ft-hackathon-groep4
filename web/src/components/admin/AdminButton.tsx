import type { ComponentPropsWithRef } from "react";
import { cn } from "@/components/ui/cn";

/*
 * The button of the admin theme (the shared ui/Button follows the Arcade style
 * of the game). A calm console button: 1px border, small radius, colour-only
 * transitions, no bounce. Primary (white) only for the one main action of a view.
 */

export type AdminButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "stop";
export type AdminButtonSize = "sm" | "md" | "lg";

const variants: Record<AdminButtonVariant, string> = {
  primary: "border-transparent bg-primary-ui text-on-primary-ui enabled:hover:bg-primary-ui/85",
  secondary: "border-line bg-surface-raised text-ink enabled:hover:border-line-strong enabled:hover:bg-surface-hover",
  ghost: "border-transparent bg-transparent text-ink-muted enabled:hover:bg-surface-hover enabled:hover:text-ink",
  danger: "border-danger/60 bg-danger-soft text-danger enabled:hover:border-danger",
  // The emergency stop: solid red, the loudest thing on a screen.
  stop: "border-transparent bg-danger text-on-danger font-semibold enabled:hover:bg-danger/90",
};

const sizes: Record<AdminButtonSize, string> = {
  sm: "h-8 px-3 text-ui-sm",
  // 44px on touch screens, 36px with a mouse.
  md: "h-11 px-4 text-ui pointer-fine:h-9",
  // Projector (host screen).
  lg: "min-h-tap-lg px-8 text-[18px] leading-6",
};

export function adminButtonClass({
  variant = "secondary",
  size = "md",
  block = false,
  className,
}: {
  variant?: AdminButtonVariant;
  size?: AdminButtonSize;
  block?: boolean;
  className?: string;
} = {}) {
  return cn(
    "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-sm border font-medium whitespace-nowrap select-none",
    "transition-[background-color,border-color,color] duration-150 ease-standard motion-reduce:transition-none",
    "disabled:cursor-not-allowed disabled:opacity-45 aria-disabled:pointer-events-none aria-disabled:opacity-45",
    variants[variant],
    sizes[size],
    block && "w-full",
    className,
  );
}

type AdminButtonProps = ComponentPropsWithRef<"button"> & {
  variant?: AdminButtonVariant;
  size?: AdminButtonSize;
  block?: boolean;
};

export function AdminButton({
  variant = "secondary",
  size = "md",
  block = false,
  type = "button",
  className,
  ...props
}: AdminButtonProps) {
  return <button type={type} className={adminButtonClass({ variant, size, block, className })} {...props} />;
}
