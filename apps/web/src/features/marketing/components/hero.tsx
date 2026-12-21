import { ArrowRight, PlayCircle, UserRound } from "lucide-react";
import Link from "next/link";
import { GUTTER } from "@/components/layout/gutter";
import { Reveal } from "@/components/motion/reveal";
import { Tilt } from "@/components/motion/tilt";
import { Eyebrow } from "@/components/ui/eyebrow";
import { cn } from "@/lib/cn";
import { AppWindow } from "./app-window";
import { ACCENT, GHOST_BUTTON, MUTED, PRIMARY_BUTTON, SECTION } from "./styles";

const WINDOW_LABEL =
  "An Emmaus Bible study: video tiles, the shared Bible, a quiz and the people list";

/**
 * Opening: the promise set like a book's title page (heading left, the
 * explanation and buttons beside it), then the Emmaus room at full width.
 */
export function Hero() {
  return (
    <section className={SECTION}>
      <div className={cn("flex w-full flex-col gap-12 pb-20 pt-14 sm:pt-20 lg:gap-16", GUTTER)}>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-end">
          <div className="flex flex-col gap-6">
            <Reveal>
              <Eyebrow>Inspired by Luke 24 · for churches of every size</Eyebrow>
            </Reveal>
            <Reveal delay={80}>
              <h1
                className={cn(
                  "font-display text-[2.5rem] font-semibold leading-[1.05]",
                  "sm:text-[3.5rem] xl:text-[4.25rem]",
                )}
              >
                Gather your church online.
                <br />
                <em className={ACCENT}>Walk the Word together.</em>
              </h1>
            </Reveal>
          </div>
          <Reveal delay={160} className="flex flex-col gap-6 lg:pb-2">
            <p className={cn("max-w-xl text-title font-normal", MUTED)}>
              Video Bible studies, voice prayer rooms and Sunday livestreams, with a shared Bible
              that follows the leader, live quizzes and recordings, under your church&apos;s own
              name.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/register" className={PRIMARY_BUTTON}>
                Register your church free <ArrowRight size={18} aria-hidden />
              </Link>
              <Link href="/join" className={GHOST_BUTTON}>
                Join your church <UserRound size={18} aria-hidden />
              </Link>
              <Link href="/#how" className={GHOST_BUTTON}>
                How it works <PlayCircle size={18} aria-hidden />
              </Link>
            </div>
            <p className={cn("text-small", MUTED)}>
              Going to a church that already uses Emmaus? Join as an individual and find your
              church by name.
            </p>
          </Reveal>
        </div>

        <Reveal delay={240}>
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
