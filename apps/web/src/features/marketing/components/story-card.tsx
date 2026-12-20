import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { GUTTER } from "@/components/layout/gutter";
import { Reveal } from "@/components/motion/reveal";
import { Photo } from "@/components/ui/photo";
import { cn } from "@/lib/cn";
import { SECTION } from "./styles";

const SHADE =
  "absolute inset-0 bg-gradient-to-l from-brand-night via-brand-night/80 to-brand-night/10";
const BODY =
  "relative ml-auto flex min-h-[30rem] max-w-xl flex-col items-start justify-end gap-5 " +
  "p-8 sm:p-12 lg:items-end lg:text-right";
const LIME_BUTTON =
  "inline-flex h-12 items-center gap-2 rounded-pill bg-brand-lime px-6 font-semibold " +
  "text-brand-night no-underline hover:opacity-90";

/** Why Emmaus exists: a large photo with the story on the right. */
export function StoryCard() {
  return (
    <section className={SECTION}>
      <div className={cn("w-full py-24", GUTTER)}>
        <Reveal>
          <article className="relative min-h-[30rem] overflow-hidden rounded-card text-brand-paper">
            <Photo name="motherChild" sizes="100vw" className="absolute inset-0" />
            <div aria-hidden className={SHADE} />
            <div className={BODY}>
              <p className="text-label font-semibold uppercase text-brand-lime">
                Why Emmaus exists
              </p>
              <h2
                className={cn(
                  "font-display text-[2.25rem] font-semibold leading-tight",
                  "sm:text-[3rem]",
                )}
              >
                Built for a church that was tired of juggling apps
              </h2>
              <p className="text-body text-brand-paper/90">
                A video link here, a group chat there, a Bible app and a spreadsheet of who is
                coming. Emmaus puts the study, the prayer meeting and the Sunday service in one
                place that belongs to the church.
              </p>
              <Link href="/register" className={LIME_BUTTON}>
                Give your church a home <ArrowRight size={16} aria-hidden />
              </Link>
            </div>
          </article>
        </Reveal>
      </div>
    </section>
  );
}
