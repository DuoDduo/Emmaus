import { cn } from "@/lib/cn";

/** Fixed bar heights, so the shape looks like speech rather than noise. */
const BARS = [30, 55, 80, 45, 95, 60, 35, 70, 100, 50, 75, 40, 85, 55, 30, 65, 90, 45, 70, 35];

/** Pulsing voice bars, for the prayer-room card. Still for reduced-motion users. */
export function VoiceWave({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("flex h-12 items-center gap-1", className)}>
      {BARS.map((height, index) => (
        <span
          key={index}
          className={cn(
            "w-1.5 origin-center animate-voice rounded-full",
            "bg-current motion-reduce:animate-none",
          )}
          style={{ height: `${height}%`, animationDelay: `${(index % 7) * 110}ms` }}
        />
      ))}
    </div>
  );
}
