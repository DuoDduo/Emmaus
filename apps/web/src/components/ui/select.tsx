import { ChevronDown } from "lucide-react";
import { useId, type ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { FIELD_BOX, FIELD_HINT, FIELD_LABEL } from "./field";

export interface SelectProps extends ComponentProps<"select"> {
  label: string;
  /** Keeps the label for screen readers but hides it on screen (e.g. inside a list row). */
  hideLabel?: boolean;
  /** A short line under the label. */
  hint?: string;
}

/** A labelled drop-down, styled to match Input. */
export function Select({
  label,
  hideLabel,
  hint,
  className,
  id,
  children,
  ...props
}: SelectProps) {
  const fallbackId = useId();
  const selectId = id ?? fallbackId;
  const hintId = `${selectId}-hint`;

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={selectId} className={cn(FIELD_LABEL, hideLabel && "sr-only")}>
        {label}
      </label>
      {hint && (
        <p id={hintId} className={FIELD_HINT}>
          {hint}
        </p>
      )}
      <div className="relative">
        <select
          id={selectId}
          aria-describedby={hint ? hintId : undefined}
          className={cn(FIELD_BOX, "h-12 cursor-pointer appearance-none pl-4 pr-10", className)}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          size={18}
          aria-hidden
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-text-2"
        />
      </div>
    </div>
  );
}
