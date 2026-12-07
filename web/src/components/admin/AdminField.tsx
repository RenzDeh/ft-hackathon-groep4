import { useId, type ComponentPropsWithRef, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/*
 * Form fields of the admin: a label above, an optional hint, and an error in
 * words under the field (linked with aria-describedby). 1px border, small radius.
 */

export const inputClass = cn(
  "w-full rounded-md border border-line bg-surface-raised px-3 text-ui text-ink placeholder:text-ink-muted/70",
  "transition-[border-color] duration-150 ease-standard motion-reduce:transition-none",
  "hover:border-line-strong focus-visible:border-focus",
  "aria-invalid:border-danger disabled:cursor-not-allowed disabled:opacity-50",
);

type FieldRender = (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode;

export function Field({
  label,
  hint,
  error,
  optional,
  children,
  className,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  optional?: boolean;
  /** Renders the control with the ids for its label, hint and error. */
  children: FieldRender;
  className?: string;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={id} className="flex items-baseline gap-2 text-ui-sm font-medium text-ink">
        {label}
        {optional && <span className="font-normal text-ink-muted">Optional</span>}
      </label>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {hint && !error && (
        <p id={hintId} className="text-ui-sm text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-ui-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function TextInput({ className, ...props }: ComponentPropsWithRef<"input">) {
  return <input className={cn(inputClass, "h-11 pointer-fine:h-9", className)} {...props} />;
}

export function Select({ className, ...props }: ComponentPropsWithRef<"select">) {
  return <select className={cn(inputClass, "h-11 cursor-pointer pr-8 pointer-fine:h-9", className)} {...props} />;
}

export function TextArea({ className, ...props }: ComponentPropsWithRef<"textarea">) {
  return <textarea className={cn(inputClass, "min-h-40 py-2 font-mono text-ui-sm", className)} {...props} />;
}
