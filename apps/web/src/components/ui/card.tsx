import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** A bordered surface. The brand prefers borders to shadows. Its own padding (`p-0` for a
 * list whose rows have theirs) replaces the usual one: two would compete in the CSS. */
export function Card({ className, ...props }: ComponentProps<"div">) {
  const padded = /(^|\s)p-\d/.test(className ?? "");
  return (
    <div
      className={cn("rounded-card border border-line bg-surface", !padded && "p-5", className)}
      {...props}
    />
  );
}

/** Small caps label above a card's title, e.g. "TONIGHT". */
export function CardEyebrow({ className, ...props }: ComponentProps<"p">) {
  return (
    <p className={cn("text-label font-semibold uppercase text-text-2", className)} {...props} />
  );
}

export function CardTitle({ className, ...props }: ComponentProps<"h3">) {
  return <h3 className={cn("text-title text-text", className)} {...props} />;
}
