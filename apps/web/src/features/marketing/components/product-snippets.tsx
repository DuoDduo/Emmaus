import { BookOpen, Mic, Timer, Video } from "lucide-react";
import { cn } from "@/lib/cn";

/*
  Small, real-looking pieces of the Emmaus interface, used instead of stock photos.
  They are illustrations: no names, numbers or results are claimed.
*/

const TILE_SHADES = ["bg-brand-forest", "bg-[#2a5240]", "bg-[#356450]", "bg-[#244a39]"];

/** A live room: four video tiles, a LIVE label and the control bar. */
export function RoomSnippet({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-col gap-2 rounded-card bg-brand-night p-3", className)}>
      <div className="flex items-center justify-between text-brand-paper">
        <span className="text-label font-semibold uppercase">Bible study</span>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-pill bg-brand-lime",
            "px-2 py-0.5 text-label font-semibold text-brand-night",
          )}
        >
          <span className="size-1.5 animate-pulse rounded-full bg-current" /> Live
        </span>
      </div>
      <div className="grid flex-1 grid-cols-2 gap-2">
        {TILE_SHADES.map((shade, index) => (
          <div key={shade} className={cn("grid place-items-center rounded-input", shade)}>
            <span
              className={cn(
                "grid size-9 place-items-center rounded-full",
                "bg-brand-paper/15 font-display text-brand-paper",
              )}
            >
              {"AEJR"[index]}
            </span>
          </div>
        ))}
      </div>
      <div className="flex justify-center gap-2 text-brand-paper">
        <span className="grid size-8 place-items-center rounded-full bg-brand-paper/15">
          <Mic size={14} />
        </span>
        <span className="grid size-8 place-items-center rounded-full bg-brand-paper/15">
          <Video size={14} />
        </span>
      </div>
    </div>
  );
}

/** The shared Bible panel, following the leader. Scripture: Luke 24:32, KJV (public domain). */
export function BibleSnippet({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-col gap-2 rounded-card bg-surface p-4 text-text", className)}>
      <span
        className={cn(
          "inline-flex items-center gap-1.5 self-start rounded-pill",
          "bg-chip px-2 py-0.5 text-label font-semibold uppercase",
        )}
      >
        <BookOpen size={12} /> Following the leader
      </span>
      <p className="font-display text-title">Luke 24:32</p>
      <p className="font-display text-small leading-relaxed text-text-2">
        Did not our heart burn within us, while he talked with us by the way, and while he opened
        to us the scriptures?
      </p>
    </div>
  );
}

/** A live quiz question with a countdown. */
export function QuizSnippet({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-col gap-2 rounded-card bg-surface p-4 text-text", className)}>
      <div className="flex items-center justify-between">
        <span className="text-label font-semibold uppercase text-text-2">Quiz</span>
        <span className="inline-flex items-center gap-1 text-small font-semibold">
          <Timer size={14} /> 12s
        </span>
      </div>
      <p className="text-small font-semibold">Where were the two disciples walking to?</p>
      <div className="grid grid-cols-2 gap-1.5 text-small">
        <span className="rounded-input border-2 border-action px-2 py-1 font-semibold">
          Emmaus
        </span>
        <span className="rounded-input border border-line px-2 py-1">Jericho</span>
      </div>
    </div>
  );
}
