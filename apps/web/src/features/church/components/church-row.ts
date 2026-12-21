import { cn } from "@/lib/cn";

/** A linked church row (account page, your churches). */
export const CHURCH_ROW = cn(
  "flex items-center gap-3 rounded-card border border-line bg-surface p-4",
  "text-text no-underline hover:bg-panel",
);

/** The same row when it is not a link (search results, where the row holds a button). */
export const CHURCH_ROW_STATIC = cn(
  "flex items-center gap-3 rounded-card border border-line bg-surface p-4 text-text",
);
