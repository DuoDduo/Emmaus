import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const VARIANTS = {
  /** The one main action on a screen. */
  primary: "bg-action text-on-action hover:bg-action-hover",
  secondary: "border border-line bg-surface text-text hover:border-text-2 hover:bg-panel",
  ghost: "text-text hover:bg-panel",
  /** Leaving a room, deleting. */
  danger: "bg-error text-on-error hover:brightness-95",
} as const;

/** Heights keep every button at least 40px tall, a comfortable touch target. */
const SIZES = {
  sm: "h-10 px-4 text-small",
  md: "h-11 px-5 text-body",
  lg: "h-13 px-7 text-title",
} as const;

type Variant = keyof typeof VARIANTS;
type Size = keyof typeof SIZES;

/** Button classes, also used to style a link as a button (e.g. "Join"). */
export function buttonStyles(variant: Variant = "primary", size: Size = "md"): string {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-pill font-semibold",
    "whitespace-nowrap no-underline",
    "transition-[background-color,border-color,color,filter] duration-150",
    "disabled:pointer-events-none disabled:opacity-50 aria-disabled:opacity-50",
    VARIANTS[variant],
    SIZES[size],
  );
}

export interface ButtonProps extends ComponentProps<"button"> {
  variant?: Variant;
  size?: Size;
}

/** Pill-shaped button. Use one `primary` button per screen. */
export function Button({
  variant = "primary",
  size = "md",
  type = "button",
  className,
  ...props
}: ButtonProps) {
  return <button type={type} className={cn(buttonStyles(variant, size), className)} {...props} />;
}
