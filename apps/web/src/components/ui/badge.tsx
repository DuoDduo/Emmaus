import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const TONES = {
  neutral: "bg-chip text-text",
  /** LIVE and the recording state: the only place the action colour fills a label. */
  live: "bg-action text-on-action",
  success: "border border-line text-success",
  warning: "border border-line text-warning",
} as const;

export interface BadgeProps extends ComponentProps<"span"> {
  tone?: keyof typeof TONES;
}

/** A small status label. `live` adds a pulsing dot. */
export function Badge({ tone = "neutral", className, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-pill px-2.5 py-0.5",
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
