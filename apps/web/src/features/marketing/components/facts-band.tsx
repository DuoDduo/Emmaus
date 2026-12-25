import { GUTTER } from "@/components/layout/gutter";
import { CountUp } from "@/components/motion/count-up";
import { Reveal } from "@/components/motion/reveal";
import { Photo } from "@/components/ui/photo";
import { cn } from "@/lib/cn";

/** True facts about the product, never invented usage numbers. */
const FACTS = [
  { value: 3, label: "Room types: video, voice and livestream" },
  { value: 5, label: "Church roles, from member to owner" },
  { value: 2, label: "Ways to join: browser or Android app" },
  { value: 200, label: "Members free on the starter plan" },
];

const SHADE = "absolute inset-0 bg-brand-night/80";
const STATEMENT =
  "mx-auto max-w-4xl text-center font-display text-[2.25rem] font-semibold " +
  "leading-tight sm:text-[3.25rem]";

/**
 * A full-width photo band: one statement and plain facts that count up.
 * Fixed brand colours, so it reads the same in both themes
 * (Paper on Night about 16:1, Lime on Night 12.5:1).
 */
export function FactsBand() {
  return (
    <section className="relative overflow-hidden text-brand-paper">
      <Photo name="youthGroup" sizes="100vw" className="absolute inset-0" />
      <div aria-hidden className={SHADE} />
      <div className={cn("relative flex w-full flex-col gap-16 py-24 sm:py-32", GUTTER)}>
        <Reveal>
          <h2 className={STATEMENT}>
            Your leaders stay with the people.{" "}
            <em className="font-normal italic text-brand-lime">
              Emmaus takes care of the links, screens and reminders.
            </em>
          </h2>
        </Reveal>
        <dl className="grid grid-cols-2 gap-y-10 lg:grid-cols-4">
          {FACTS.map((fact, index) => (
            <Reveal
              key={fact.label}
              delay={index * 100}
              className="flex flex-col-reverse items-center justify-end gap-3 text-center"
            >
              <dt className="max-w-[14rem] text-small uppercase tracking-wider text-brand-paper/80">
                {fact.label}
              </dt>
              <dd className="font-display text-[3.5rem] leading-none sm:text-[4.5rem]">
                <CountUp value={fact.value} />
              </dd>
            </Reveal>
          ))}
        </dl>
      </div>
    </section>
  );
}
