import { GUTTER } from "@/components/layout/gutter";
import { Reveal } from "@/components/motion/reveal";
import { cn } from "@/lib/cn";
import { publicFile } from "@/lib/site";
import { ACCENT, MUTED, SECTION_ALT, SECTION_TITLE } from "./styles";

/** The walkthrough's chapters, as written on screen in the video. */
const CHAPTERS = [
  "Join a session as a guest",
  "Become a member",
  "Find your way around",
  "The schedule",
  "The live room",
  "For leaders",
  "For pastors and owners",
];

const FRAME = "w-full rounded-card border border-line bg-brand-forest shadow-sm";

/**
 * The seven-minute walkthrough. Phones get the upright version, where the writing is
 * large enough to read. Nothing is downloaded until someone presses play.
 */
export function Walkthrough() {
  return (
    <section id="walkthrough" className={cn(SECTION_ALT, "scroll-mt-16")}>
      <div className={cn("flex w-full flex-col items-center gap-10 py-24", GUTTER)}>
        <Reveal className="flex flex-col gap-4 text-center">
          <h2 className={SECTION_TITLE}>
            See Emmaus <em className={ACCENT}>from the inside</em>
          </h2>
          <p className={cn("mx-auto max-w-2xl text-body", MUTED)}>
            A seven-minute walkthrough, from opening a guest link to leading a live study.
          </p>
        </Reveal>
        <Reveal className="flex w-full max-w-5xl flex-col items-center gap-6">
          <video
            controls
            playsInline
            preload="none"
            poster={publicFile("/walkthrough/walkthrough.jpg")}
            aria-label="Emmaus walkthrough video"
            className={cn(FRAME, "hidden aspect-video sm:block")}
          >
            <source src={publicFile("/walkthrough/walkthrough.mp4")} type="video/mp4" />
          </video>
          <video
            controls
            playsInline
            preload="none"
            poster={publicFile("/walkthrough/walkthrough-phone.jpg")}
            aria-label="Emmaus walkthrough video"
            className={cn(FRAME, "aspect-[9/16] max-w-sm sm:hidden")}
          >
            <source src={publicFile("/walkthrough/walkthrough-phone.mp4")} type="video/mp4" />
          </video>
          <ul className="flex flex-wrap justify-center gap-2" aria-label="In this video">
            {CHAPTERS.map((chapter) => (
              <li
                key={chapter}
                className="rounded-pill border border-line bg-surface px-4 py-2 text-small"
              >
                {chapter}
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}
