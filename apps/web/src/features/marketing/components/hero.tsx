import { ArrowRight, PlayCircle } from "lucide-react";
import Link from "next/link";
import { GUTTER } from "@/components/layout/gutter";
import { Reveal } from "@/components/motion/reveal";
import { Tilt } from "@/components/motion/tilt";
import { cn } from "@/lib/cn";
import { AppWindow } from "./app-window";
import { ACCENT, GHOST_BUTTON, MUTED, PRIMARY_BUTTON, SECTION } from "./styles";

const GLOW =
  "pointer-events-none absolute inset-x-0 top-0 h-[40rem] " +
  "bg-[radial-gradient(55%_60%_at_50%_0%,var(--role-highlight),transparent)] opacity-60";

const WINDOW_LABEL =
  "An Emmaus Bible study: video tiles, the shared Bible, a quiz and the people list";

/** Opening: a large serif promise, then the Emmaus room filling the screen width. */
export function Hero() {
  return (
    <section className={cn("relative overflow-hidden", SECTION)}>
      <div aria-hidden className={GLOW} />
      <div className={cn("relative flex w-full flex-col gap-14 pb-20 pt-16 sm:pt-24", GUTTER)}>
        <div className="flex flex-col items-center gap-6 text-center">
          <Reveal>
            <p
              className={cn(
                "rounded-full border border-line bg-surface px-3 py-1",
                "text-small text-text-2",
              )}
            >
              Inspired by Luke 24 · for churches of every size
            </p>
          </Reveal>
          <Reveal delay={80}>
            <h1
              className={cn(
                "max-w-5xl font-display text-[2.75rem] font-semibold leading-[1.05]",
                "sm:text-[4rem] xl:text-[5.25rem]",
              )}
            >
              Gather your church online.
              <br />
              <em className={ACCENT}>Walk the Word together.</em>
            </h1>
          </Reveal>
          <Reveal delay={160}>
            <p className={cn("max-w-2xl text-title font-normal", MUTED)}>
              Video Bible studies, voice prayer rooms and Sunday livestreams, with a shared Bible
              that follows the leader, live quizzes and recordings, under your church&apos;s own
              name.
            </p>
          </Reveal>
          <Reveal delay={240} className="flex flex-wrap justify-center gap-3">
            <Link href="/register" className={PRIMARY_BUTTON}>
              Register your church free <ArrowRight size={18} aria-hidden />
            </Link>
            <Link href="/#how" className={GHOST_BUTTON}>
              How it works <PlayCircle size={18} aria-hidden />
            </Link>
          </Reveal>
        </div>

        <Reveal delay={320}>
          <div role="img" aria-label={WINDOW_LABEL}>
            <Tilt maxDegrees={3} className="relative">
              <AppWindow />
            </Tilt>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
