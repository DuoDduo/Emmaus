import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/**
 * A dense data table for admin screens. It scrolls sideways inside its own
 * frame on a phone, so the page itself never does.
 */
export function Table({ className, ...props }: ComponentProps<"table">) {
  return (
    <div className="overflow-x-auto rounded-card border border-line bg-surface">
      <table className={cn("w-full border-collapse text-left text-small", className)} {...props} />
    </div>
  );
}

export function Th({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      scope="col"
      className={cn(
        "whitespace-nowrap border-b border-line bg-panel px-4 py-2.5",
        "text-label font-semibold uppercase text-text-2",
        className,
      )}
      {...props}
    />
  );
}

export function Td({ className, ...props }: ComponentProps<"td">) {
  return (
    <td
      className={cn("border-b border-line px-4 py-3 align-top last:pr-4", className)}
      {...props}
    />
  );
}
