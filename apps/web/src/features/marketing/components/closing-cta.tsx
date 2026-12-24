import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { GUTTER } from "@/components/layout/gutter";
import { Reveal } from "@/components/motion/reveal";
import { cn } from "@/lib/cn";
import { ACCENT, GHOST_BUTTON, MUTED, PRIMARY_BUTTON, SECTION } from "./styles";

const STATEMENT =
  "font-display text-[2.5rem] font-semibold leading-[1.05] sm:text-[3.5rem] xl:text-[4.25rem]";

/** The last word before the footer: a large statement, then the two ways in: register a
 * church, or join one as an individual. */
export function ClosingCta() {
  return (
    <section className={SECTION}>
      <div
        className={cn("flex w-full flex-col items-center gap-8 pb-24 pt-8 text-center", GUTTER)}
      >
        <Reveal>
          <h2 className={STATEMENT}>
            Open the Word.
            <br />
            <em className={ACCENT}>Walk it together.</em>
          </h2>
        </Reveal>
        <Reveal delay={120} className="flex flex-col items-center gap-3">
          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/register" className={PRIMARY_BUTTON}>
              Register your church free <ArrowRight size={18} aria-hidden />
            </Link>
            <Link href="/join" className={GHOST_BUTTON}>
              Join your church as a member
            </Link>
          </div>
          <p className={cn("text-small", MUTED)}>Free for churches of up to 200 members.</p>
        </Reveal>
      </div>
    </section>
  );
}
