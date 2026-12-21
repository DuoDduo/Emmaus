import { useId, type ComponentProps } from "react";

export interface CheckboxProps extends Omit<ComponentProps<"input">, "type"> {
  label: string;
  /** One line explaining what turning it on does. */
  description?: string;
}

/** A labelled checkbox with an optional explanation underneath. */
export function Checkbox({ label, description, id, ...props }: CheckboxProps) {
  const fallbackId = useId();
  const boxId = id ?? fallbackId;

  return (
    <div className="flex items-start gap-3">
      <input
        id={boxId}
        type="checkbox"
        className="mt-1 size-5 shrink-0 accent-action"
        {...props}
      />
      <label htmlFor={boxId} className="flex flex-col gap-0.5">
        <span className="text-body font-semibold text-text">{label}</span>
        {description && <span className="text-small text-text-2">{description}</span>}
      </label>
    </div>
  );
}
