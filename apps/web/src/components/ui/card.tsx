import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** A bordered surface. The brand prefers borders to shadows. */
export function Card({ className, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("rounded-card border border-line bg-surface p-5", className)} {...props} />
  );
}

/** Small caps label above a card's title, e.g. "TONIGHT". */
export function CardEyebrow({ className, ...props }: ComponentProps<"p">) {
  return (
    <p
      className={cn("text-label font-semibold uppercase text-text-2", className)}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: ComponentProps<"h3">) {
  return <h3 className={cn("text-title text-text", className)} {...props} />;
}
