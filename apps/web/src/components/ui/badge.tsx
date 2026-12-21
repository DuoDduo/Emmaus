import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const TONES = {
  neutral: "bg-chip text-text",
  /** LIVE and the recording state: the only place the action colour fills a label. */
  live: "bg-action text-on-action",
  /* Tinted fills: the label reads as a state, not as a button. */
  success: "bg-success/12 text-success",
  warning: "bg-warning/12 text-warning",
  error: "bg-error/10 text-error",
} as const;

export interface BadgeProps extends ComponentProps<"span"> {
  tone?: keyof typeof TONES;
}

/** A small status label. `live` adds a pulsing dot. */
export function Badge({ tone = "neutral", className, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1.5 rounded-pill px-2.5 py-1",
        "text-label font-semibold uppercase",
        TONES[tone],
        className,
      )}
      {...props}
    >
      {tone === "live" && (
        <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-current" />
      )}
      {children}
    </span>
  );
}
