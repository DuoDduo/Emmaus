import { cn } from "@/lib/cn";

export interface NavLink {
  href: string;
  label: string;
  /** Kept for callers; every link now shows, inline on wide screens or in the menu. */
  wideOnly?: boolean;
}

/** Shared by header links and the account links next to them. */
export const NAV_LINK_CLASSES = cn(
  "inline-flex h-10 shrink-0 items-center rounded-pill px-2 sm:px-3 text-small font-semibold",
  "text-text no-underline hover:bg-panel",
);
