import { useId, type ComponentProps } from "react";
import { cn } from "@/lib/cn";

export interface SelectProps extends ComponentProps<"select"> {
  label: string;
  /** Keeps the label for screen readers but hides it on screen (e.g. inside a list row). */
  hideLabel?: boolean;
}

/** A labelled drop-down, styled to match Input. */
export function Select({ label, hideLabel, className, id, children, ...props }: SelectProps) {
  const fallbackId = useId();
  const selectId = id ?? fallbackId;

  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={selectId}
        className={cn("text-small font-semibold text-text", hideLabel && "sr-only")}
      >
        {label}
      </label>
      <select
        id={selectId}
        className={cn(
          "h-12 w-full rounded-input border border-line bg-surface px-3 text-body text-text",
          "disabled:opacity-60",
          className,
        )}
        {...props}
      >
        {children}
      </select>
    </div>
  );
}
