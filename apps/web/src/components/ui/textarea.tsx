import { useId, type ComponentProps } from "react";
import { cn } from "@/lib/cn";

export interface TextareaProps extends ComponentProps<"textarea"> {
  label: string;
  /** A short line under the label, e.g. how the text is used. */
  hint?: string;
}

/** A labelled multi-line text field, styled to match Input. */
export function Textarea({ label, hint, className, id, ...props }: TextareaProps) {
  const fallbackId = useId();
  const fieldId = id ?? fallbackId;
  const hintId = `${fieldId}-hint`;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={fieldId} className="text-small font-semibold text-text">
        {label}
      </label>
      {hint && (
        <p id={hintId} className="text-small text-text-2">
          {hint}
        </p>
      )}
      <textarea
        id={fieldId}
        aria-describedby={hint ? hintId : undefined}
        className={cn(
          "min-h-28 w-full rounded-input border border-line bg-surface px-4 py-3",
          "text-body text-text placeholder:text-text-2",
          className,
        )}
        {...props}
      />
    </div>
  );
}
