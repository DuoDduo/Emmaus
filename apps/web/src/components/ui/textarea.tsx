import { useId, type ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { FIELD_BOX, FIELD_HINT, FIELD_LABEL } from "./field";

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
      <label htmlFor={fieldId} className={FIELD_LABEL}>
        {label}
      </label>
      {hint && (
        <p id={hintId} className={FIELD_HINT}>
          {hint}
        </p>
      )}
      <textarea
        id={fieldId}
        aria-describedby={hint ? hintId : undefined}
        className={cn(FIELD_BOX, "min-h-28 px-4 py-3", className)}
        {...props}
      />
    </div>
  );
}
