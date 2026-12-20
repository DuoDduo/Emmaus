import { ArrowRight, BellRing, Smartphone } from "lucide-react";
import Link from "next/link";
import { GUTTER } from "@/components/layout/gutter";
import { Reveal } from "@/components/motion/reveal";
import { Photo } from "@/components/ui/photo";
import { cn } from "@/lib/cn";
import { LaptopFrame, PhoneFrame } from "./device-frames";
import { RoomPreview } from "./room-preview";
import { ACCENT, CARD, KICKER, MUTED, SECTION, SECTION_TITLE } from "./styles";

const CARD_BODY = cn(CARD, "flex h-full flex-col gap-6 overflow-hidden p-6 sm:p-8");

/** Two halves of Emmaus, side by side: the gathering, and the week in between. */
export function DuoSection() {
  return (
    <section id="how" className={cn(SECTION, "scroll-mt-20")}>
      <div className={cn("flex w-full flex-col gap-12 py-24", GUTTER)}>
        <Reveal>
          <h2 className={SECTION_TITLE}>
            One home, from Sunday service <em className={ACCENT}>to the week ahead</em>
          </h2>
        </Reveal>

        <div className="grid gap-5 lg:grid-cols-2">
          <Reveal>
            <article className={CARD_BODY}>
              <div className="flex flex-col gap-2">
                <p className={KICKER}>Emmaus rooms</p>
                <h3 className="text-h2">Gather face to face, wherever people are</h3>
                <p className={cn("max-w-lg text-body", MUTED)}>
                  Video studies, voice prayer rooms and livestreams, with leaders in control of who
                  speaks, what passage everyone sees, and when the quiz begins.
                </p>
              </div>
              <LaptopFrame className="mt-auto w-full">
                <RoomPreview />
              </LaptopFrame>
            </article>
          </Reveal>

          <Reveal delay={120}>
            <article className={CARD_BODY}>
              <div className="flex flex-col gap-2">
                <p className={KICKER}>On every phone</p>
                <h3 className="text-h2">Carry the Word through the week</h3>
                <p className={cn("max-w-lg text-body", MUTED)}>
                  Members join from their phones with nothing to install, get a reminder before each
                  study, and catch up on recordings they missed.
                </p>
              </div>
              <div className="mt-auto grid grid-cols-[1fr_1.1fr] items-end gap-5">
                <PhoneFrame className="aspect-[9/18]">
                  <Photo
                    name="ankaraPhone"
                    sizes="(min-width: 1024px) 18vw, 40vw"
                    className="absolute inset-0"
                  />
                </PhoneFrame>
                <div className="flex flex-col gap-3 pb-4">
                  <div className="rounded-xl border border-line bg-surface p-3 shadow-lg">
                    <p
                      className={cn(
                        "inline-flex items-center gap-1.5 text-label",
                        "font-semibold uppercase text-action",
                      )}
                    >
                      <BellRing size={13} aria-hidden /> Reminder
                    </p>
                    <p className="mt-1 text-small font-semibold">
                      Tuesday Bible study starts in 1 hour
                    </p>
                  </div>
                  <div className="rounded-xl bg-panel p-3">
                    <p className={cn(KICKER, "inline-flex items-center gap-1.5")}>
                      <Smartphone size={13} aria-hidden /> No app needed
                    </p>
                    <p className={cn("mt-1 text-small", MUTED)}>
                      Opens in the phone&apos;s browser.
                    </p>
                  </div>
                  <Link
                    href="/register"
                    className="inline-flex items-center gap-1 text-small font-semibold"
                  >
                    Start free <ArrowRight size={14} aria-hidden />
                  </Link>
                </div>
              </div>
            </article>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
