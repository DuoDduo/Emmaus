import { useId, type ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { FIELD_BOX, FIELD_HINT, FIELD_LABEL } from "./field";

export interface InputProps extends ComponentProps<"input"> {
  label: string;
  /** Keeps the label for screen readers but hides it on screen (e.g. answer rows). */
  hideLabel?: boolean;
  /** A short line under the label, e.g. what format is expected. */
  hint?: string;
  /** Shown under the field in the error colour, and announced to screen readers. */
  error?: string;
}

/** A labelled text field. The label is always there, never only a placeholder. */
export function Input({
  label,
  hideLabel,
  hint,
  error,
  className,
  id,
  "aria-describedby": extraDescribedBy,
  ...props
}: InputProps) {
  const fallbackId = useId();
  const inputId = id ?? fallbackId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  // Extra descriptions (such as a password checklist) are kept alongside the hint and error.
  const describedBy = [hint && hintId, error && errorId, extraDescribedBy]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={inputId} className={cn(FIELD_LABEL, hideLabel && "sr-only")}>
        {label}
      </label>
      {hint && (
        <p id={hintId} className={FIELD_HINT}>
          {hint}
        </p>
      )}
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={cn(FIELD_BOX, "h-12 px-4", className)}
        {...props}
      />
      {error && (
        <p id={errorId} role="alert" className="text-small text-error">
          {error}
        </p>
      )}
    </div>
  );
}
