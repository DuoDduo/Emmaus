import { BookOpen, Hand, Mic, MicOff, PhoneOff, Radio, Timer, Users, Video } from "lucide-react";
import type { ReactNode } from "react";
import { Photo } from "@/components/ui/photo";
import { cn } from "@/lib/cn";
import type { PhotoName } from "@/lib/photos";

/*
  The Emmaus room as a desktop app window: video grid, shared Bible, quiz and
  people. Real photographs fill the video tiles. An illustration: no real names.
*/

const TILES: { photo: PhotoName; label: string; muted?: boolean; hand?: boolean }[] = [
  { photo: "sofaCall", label: "Leader" },
  { photo: "ankaraPhone", label: "On her phone" },
  { photo: "readingAtHome", label: "Reading along", muted: true },
  { photo: "coupleLaptop", label: "From home", hand: true },
  { photo: "phoneWave", label: "On his phone" },
  { photo: "outdoorReading", label: "Outdoors", muted: true },
];

const PANEL = "flex min-h-0 flex-col gap-2 rounded-xl bg-[#1b3026] p-3";
const PANEL_TITLE =
  "inline-flex items-center gap-1.5 text-[11px] font-semibold text-brand-paper/80";

function Tab({ children, active = false }: { children: ReactNode; active?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold",
        active ? "bg-brand-lime text-brand-night" : "hidden text-brand-paper/75 sm:inline-flex",
      )}
    >
      {children}
    </span>
  );
}

function VideoTile({ tile }: { tile: (typeof TILES)[number] }) {
  return (
    <div className="relative aspect-[4/3] overflow-hidden rounded-xl">
      <Photo
        name={tile.photo}
        sizes="(min-width: 1024px) 16vw, 45vw"
        className="absolute inset-0"
      />
      <span
        className={cn(
          "absolute inset-x-1.5 bottom-1.5 flex items-center gap-1 rounded-full",
          "bg-brand-night/75 px-2 py-0.5 text-[10px] text-brand-paper",
        )}
      >
        {tile.muted ? <MicOff size={10} /> : <Mic size={10} />} {tile.label}
      </span>
      {tile.hand && (
        <span
          className={cn(
            "absolute right-1.5 top-1.5 grid size-6 place-items-center",
            "rounded-full bg-brand-lime text-brand-night",
          )}
        >
          <Hand size={12} />
        </span>
      )}
    </div>
  );
}

/** The full app window shown under the hero headline. */
export function AppWindow() {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-card border",
        "border-brand-forest/40 bg-[#122219] shadow-[var(--shadow-overlay)]",
      )}
    >
      <div className="flex items-center gap-3 border-b border-brand-paper/10 px-4 py-2.5">
        <span aria-hidden className="flex gap-1.5">
          <span className="size-2.5 rounded-full bg-brand-paper/25" />
          <span className="size-2.5 rounded-full bg-brand-paper/25" />
          <span className="size-2.5 rounded-full bg-brand-paper/25" />
        </span>
        <div className="flex gap-1">
          <Tab active>
            <Video size={12} /> Video study
          </Tab>
          <Tab>
            <Mic size={12} /> Prayer room
          </Tab>
          <Tab>
            <Radio size={12} /> Livestream
          </Tab>
        </div>
        <span
          className={cn(
            "ml-auto inline-flex items-center gap-1 rounded-full",
            "bg-brand-lime px-2 py-0.5 text-[10px] font-bold",
            "text-brand-night",
          )}
        >
          <span className="size-1.5 animate-pulse rounded-full bg-current" /> LIVE
        </span>
      </div>

      <div className="grid gap-3 p-3 md:grid-cols-[1.6fr_1fr] lg:grid-cols-[1.8fr_1fr_0.8fr]">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {TILES.map((tile) => (
            <VideoTile key={tile.photo} tile={tile} />
          ))}
        </div>

        <div className="flex flex-col gap-3">
          <div className={PANEL}>
            <span className={PANEL_TITLE}>
              <BookOpen size={12} /> Shared Bible · following the leader
            </span>
            <p className="font-display text-lg text-brand-paper">Luke 24:32</p>
            <p className="font-display text-sm leading-relaxed text-brand-paper/80">
              And they said one to another, Did not our heart burn within us, while he talked with
              us by the way, and while he{" "}
              <mark className="rounded bg-brand-lime px-1 text-brand-night">
                opened to us the scriptures?
              </mark>
            </p>
          </div>
          <div className={PANEL}>
            <span className={PANEL_TITLE}>
              <Timer size={12} /> Live quiz · 12s left
            </span>
            <p className="text-sm font-semibold text-brand-paper">Where were they walking to?</p>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              <span className="rounded-lg bg-brand-lime px-2 py-1.5 font-semibold text-brand-night">
                Emmaus
              </span>
              <span
                className={cn(
                  "rounded-lg border border-brand-paper/15 px-2 py-1.5",
                  "text-brand-paper/80",
                )}
              >
                Jericho
              </span>
            </div>
          </div>
        </div>

        <div className={cn(PANEL, "hidden lg:flex")}>
          <span className={PANEL_TITLE}>
            <Users size={12} /> People · {TILES.length} here
          </span>
          {TILES.map((tile, index) => (
            <span key={tile.photo} className="flex items-center gap-2 text-xs text-brand-paper/80">
              <Photo name={tile.photo} sizes="32px" className="size-6 shrink-0 rounded-full" />
              {index === 0 ? "Leader" : `Member ${index}`}
              {tile.hand && <Hand size={12} className="ml-auto text-brand-lime" />}
            </span>
          ))}
        </div>
      </div>

      <div className="flex justify-center gap-2 border-t border-brand-paper/10 py-2.5">
        {[Mic, Video, Hand].map((Icon, index) => (
          <span
            key={index}
            className={cn(
              "grid size-8 place-items-center rounded-full",
              "bg-brand-paper/10 text-brand-paper",
            )}
          >
            <Icon size={15} />
          </span>
        ))}
        <span className="grid size-8 place-items-center rounded-full bg-[#b42318] text-white">
          <PhoneOff size={15} />
        </span>
      </div>
    </div>
  );
}
