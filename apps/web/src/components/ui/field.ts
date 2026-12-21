import { cn } from "@/lib/cn";

/** The label above every field. */
export const FIELD_LABEL = "text-small font-semibold text-text";

/** A short explanation under the label. */
export const FIELD_HINT = "text-small text-text-2";

/** The box shared by text fields, drop-downs and text areas. */
export const FIELD_BOX = cn(
  "w-full rounded-input border border-line bg-surface text-body text-text",
  "transition-[border-color] duration-150",
  "placeholder:text-text-2/80 hover:border-text-2",
  // The page-wide focus outline (globals.css) stays; the border joins it.
  "focus-visible:border-action",
  "disabled:cursor-not-allowed disabled:bg-panel disabled:opacity-70",
  "aria-invalid:border-error",
);
