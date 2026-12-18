import { useId, type ComponentProps } from "react";
import { cn } from "@/lib/cn";

export interface InputProps extends ComponentProps<"input"> {
  label: string;
  /** Keeps the label for screen readers but hides it on screen (e.g. answer rows). */
  hideLabel?: boolean;
  /** Shown under the field in the error colour, and announced to screen readers. */
  error?: string;
}

/** A labelled text field. The label is always there, never only a placeholder. */
export function Input({ label, hideLabel, error, className, id, ...props }: InputProps) {
  const fallbackId = useId();
  const inputId = id ?? fallbackId;
  const errorId = `${inputId}-error`;

  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={inputId}
        className={cn("text-small font-semibold text-text", hideLabel && "sr-only")}
      >
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cn(
          "h-12 w-full rounded-input border border-line bg-surface px-4 text-body text-text",
          "placeholder:text-text-2",
          error && "border-error",
          className,
        )}
        {...props}
      />
      {error && (
        <p id={errorId} className="text-small text-error">
          {error}
        </p>
      )}
    </div>
  );
}
