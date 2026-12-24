import { cn } from "@/lib/cn";

/**
 * The Android app's opening screen, drawn as the app draws it
 * (apps/mobile/src/components/animated-splash.tsx). Sizes follow the width of the box it is
 * put in, so it fits any phone picture.
 */
export function AppSplash({ className }: { className?: string }) {
  return (
    <div
      role="img"
      aria-label="The Emmaus app opening, with the words: Walk the Word together"
      className={cn("@container overflow-hidden bg-[#1f4030]", className)}
    >
      <div className="relative flex h-full flex-col items-center justify-center gap-[4cqw]">
        <svg viewBox="0 0 64 64" aria-hidden className="w-[25cqw]">
          <g fill="none" stroke="#edf2e8" strokeWidth="6" strokeLinecap="round">
            <path d="M16 58 C10 44 26 36 24 24 C23 16 27 10 32 5" />
            <path d="M48 58 C54 44 38 36 40 24 C41 16 37 10 32 5" />
          </g>
          <circle cx="32" cy="41" r="5" fill="#c8f04a" />
        </svg>
        <span className="font-display text-[14cqw] font-semibold leading-none text-[#edf2e8]">
          emmaus
        </span>
        <span className="font-display text-[5cqw] italic leading-none text-[#c8f04a]">
          Walk the Word together.
        </span>
        <span className="absolute bottom-[14cqw] text-[3.6cqw] text-[#edf2e8]/70">Luke 24:32</span>
      </div>
    </div>
  );
}
