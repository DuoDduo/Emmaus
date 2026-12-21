import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** The small label above a heading, with the two-light Emmaus mark. */
export function Eyebrow({ children, onDark = false }: { children: ReactNode; onDark?: boolean }) {
  return (
    <p className="inline-flex items-center gap-2 text-small font-semibold">
      <span aria-hidden className="flex">
        <span className="size-3 rounded-full bg-brand-lime" />
        <span
          className={cn(
            "-ml-1 size-3 rounded-full",
            onDark ? "bg-brand-paper" : "bg-brand-forest",
          )}
        />
      </span>
      {children}
    </p>
  );
}
