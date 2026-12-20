import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** A laptop drawn in CSS; whatever is passed in appears on its screen. */
export function LaptopFrame({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center", className)}>
      <div
        className={cn(
          "w-full rounded-t-[22px] border-[10px] border-b-[14px]",
          "border-brand-night bg-brand-night shadow-2xl",
        )}
      >
        <div className={cn("aspect-[16/10] overflow-hidden rounded-[6px]", "bg-brand-night")}>
          {children}
        </div>
      </div>
      <div className="h-3 w-[112%] rounded-b-2xl bg-gradient-to-b from-[#2a5240] to-brand-night" />
      <div className="h-1.5 w-1/5 rounded-b-lg bg-brand-night/60" />
    </div>
  );
}

/** A phone drawn in CSS. */
export function PhoneFrame({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-[28px] shadow-2xl",
        "border-[7px] border-brand-night bg-brand-night",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute left-1/2 top-1.5 z-10 h-4 w-16 -translate-x-1/2",
          "rounded-full bg-brand-night",
        )}
      />
      {children}
    </div>
  );
}
