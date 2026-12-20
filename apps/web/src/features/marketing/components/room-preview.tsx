import { BookOpen, Hand, Mic, MicOff, PhoneOff, Video } from "lucide-react";
import type { ReactNode } from "react";
import { Photo } from "@/components/ui/photo";
import type { PhotoName } from "@/lib/photos";
import { cn } from "@/lib/cn";

/*
  An Emmaus room as it looks on a laptop, with real photographs as the video tiles.
  An illustration: no real names or results are shown.
*/

const TILES: { photo: PhotoName; muted?: boolean; leader?: boolean; hand?: boolean }[] = [
  { photo: "sofaCall", leader: true },
  { photo: "ankaraPhone" },
  { photo: "readingAtHome", muted: true },
  { photo: "coupleLaptop", hand: true },
];

function Control({ children, danger = false }: { children: ReactNode; danger?: boolean }) {
  return (
    <span
      className={cn(
        "grid size-6 place-items-center rounded-full sm:size-7",
        danger ? "bg-[#b42318] text-white" : "bg-brand-paper/15 text-brand-paper",
      )}
    >
      {children}
    </span>
  );
}

/** The room inside the laptop: video grid, shared Bible strip and controls. */
export function RoomPreview() {
  return (
    <div className="flex h-full flex-col gap-1.5 bg-brand-night p-2 text-brand-paper">
      <div className="flex items-center justify-between text-[9px] sm:text-[11px]">
        <span className="font-semibold">Tuesday Bible study</span>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full bg-brand-lime",
            "px-1.5 py-0.5 font-semibold text-brand-night",
          )}
        >
          <span className="size-1 animate-pulse rounded-full bg-current" /> LIVE
        </span>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[1fr_0.42fr] gap-1.5">
        <div className="grid min-h-0 grid-cols-2 grid-rows-2 gap-1.5">
          {TILES.map((tile) => (
            <div key={tile.photo} className="relative min-h-0 overflow-hidden rounded-md">
              <Photo
                name={tile.photo}
                sizes="(min-width: 1024px) 16vw, 30vw"
                className={cn("absolute inset-0")}
              />
              <span
                className={cn(
                  "absolute bottom-1 left-1 grid size-4 place-items-center",
                  "rounded-full bg-brand-night/70",
                )}
              >
                {tile.muted ? <MicOff size={9} /> : <Mic size={9} />}
              </span>
              {tile.leader && (
                <span
                  className={cn(
                    "absolute left-1 top-1 rounded-full bg-brand-night/70",
                    "px-1.5 text-[8px] font-semibold",
                  )}
                >
                  Leader
                </span>
              )}
              {tile.hand && (
                <span
                  className={cn(
                    "absolute right-1 top-1 grid size-4 place-items-center",
                    "rounded-full bg-brand-lime text-brand-night",
                  )}
                >
                  <Hand size={9} />
                </span>
              )}
            </div>
          ))}
        </div>
        <div
          className={cn(
            "flex min-h-0 flex-col gap-1 rounded-md bg-brand-paper",
            "p-1.5 text-brand-forest",
          )}
        >
          <span
            className={cn(
              "inline-flex items-center gap-1 text-[7px] font-semibold",
              "uppercase tracking-wider sm:text-[8px]",
            )}
          >
            <BookOpen size={8} /> Shared Bible
          </span>
          <span className="font-display text-[10px] font-semibold sm:text-xs">Luke 24:32</span>
          <span className="font-display text-[7px] leading-snug text-[#4f5b53] sm:text-[9px]">
            Did not our heart burn within us, while he talked with us by the way?
          </span>
        </div>
      </div>
      <div className="flex justify-center gap-1.5">
        <Control>
          <Mic size={12} />
        </Control>
        <Control>
          <Video size={12} />
        </Control>
        <Control>
          <Hand size={12} />
        </Control>
        <Control danger>
          <PhoneOff size={12} />
        </Control>
      </div>
    </div>
  );
}
