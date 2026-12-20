import { CalendarClock, CheckCircle2, Mic, PlayCircle, ShieldCheck, Trophy } from "lucide-react";
import type { ReactNode } from "react";
import { GUTTER } from "@/components/layout/gutter";
import { Reveal } from "@/components/motion/reveal";
import { Photo } from "@/components/ui/photo";
import { cn } from "@/lib/cn";
import { ACCENT, CARD, MUTED, SECTION_ALT, SECTION_TITLE } from "./styles";
import { VoiceWave } from "./voice-wave";

const ROW = "flex items-center gap-3 rounded-xl bg-panel px-3 py-2";

function Tile({
  title,
  text,
  children,
  className,
  delay = 0,
}: {
  title: string;
  text: string;
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <Reveal
      as="li"
      delay={delay}
      className={cn(CARD, "flex flex-col gap-5 overflow-hidden p-5", className)}
    >
      <div className="flex min-h-40 flex-1 flex-col justify-center">{children}</div>
      <div className="flex flex-col gap-1.5">
        <h3 className="text-title">{title}</h3>
        <p className={cn("text-small", MUTED)}>{text}</p>
      </div>
    </Reveal>
  );
}

/** Example quiz standings shown in the tile (an illustration, not real results). */
const LEADERBOARD = [
  { name: "Tuesday group", points: 4250 },
  { name: "Youth fellowship", points: 3900 },
  { name: "Choir", points: 3120 },
];

const SCHEDULE = [
  { day: "Tue", name: "Bible study", time: "7:00 pm" },
  { day: "Wed", name: "Midweek prayer", time: "6:30 pm" },
  { day: "Sun", name: "Service livestream", time: "9:00 am" },
];

const LEADER_ACTIONS = ["Invitation link sent", "Join request approved", "New leader chosen"];

/** Tools for every gathering: each tile shows a real piece of Emmaus. */
export function Bento() {
  return (
    <section id="features" className={cn(SECTION_ALT, "scroll-mt-20")}>
      <div className={cn("flex w-full flex-col gap-12 py-24", GUTTER)}>
        <Reveal>
          <h2 className={SECTION_TITLE}>
            Tools for every gathering <em className={ACCENT}>and the days between</em>
          </h2>
        </Reveal>
        <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          <Tile
            className="md:col-span-2"
            title="A Bible the whole room reads together"
            text="When the leader turns to a passage, every screen follows, laptop or phone."
          >
            <div className="grid items-center gap-4 sm:grid-cols-[1fr_1.2fr]">
              <Photo
                name="handsBible"
                sizes="(min-width: 1280px) 25vw, 45vw"
                className="aspect-[4/3] rounded-xl"
              />
              <div className="flex flex-col gap-2 rounded-xl bg-brand-forest p-5 text-brand-paper">
                <p className="text-label font-semibold uppercase text-brand-lime">
                  Following the leader
                </p>
                <p className="font-display text-h2">Psalm 23:1</p>
                <p className="font-display text-body text-brand-paper/90">
                  The LORD is my shepherd; I shall not want.
                </p>
              </div>
            </div>
          </Tile>

          <Tile
            delay={100}
            title="Quizzes that bring the study to life"
            text="Questions appear for everyone at once; faster right answers score more."
          >
            <ol className="flex flex-col gap-2">
              {LEADERBOARD.map((row, index) => (
                <li key={row.name} className={ROW}>
                  <span
                    className={cn(
                      "grid size-7 place-items-center rounded-full text-small font-bold",
                      index === 0 ? "bg-brand-lime text-brand-night" : "bg-surface text-text",
                    )}
                  >
                    {index === 0 ? <Trophy size={14} aria-hidden /> : index + 1}
                  </span>
                  <span className="flex-1 text-small">{row.name}</span>
                  <span className="text-small font-semibold text-action">{row.points}</span>
                </li>
              ))}
            </ol>
          </Tile>

          <Tile
            title="Prayer rooms that work on weak data"
            text="Voice-only rooms for intercession and midweek prayer."
          >
            <div className="flex flex-col gap-4 rounded-xl bg-brand-forest p-5 text-brand-lime">
              <span
                className={cn(
                  "inline-flex items-center gap-2 text-small font-semibold",
                  "text-brand-paper",
                )}
              >
                <Mic size={16} aria-hidden className="text-brand-lime" /> Midweek prayer · voice
                only
              </span>
              <VoiceWave />
            </div>
          </Tile>

          <Tile
            delay={100}
            title="Recordings for those who missed it"
            text="Save a study and watch it later, privately, inside your church."
          >
            <div className="relative">
              <Photo
                name="worshipGele"
                sizes="(min-width: 1280px) 30vw, 45vw"
                className="aspect-[16/10] rounded-xl"
              />
              <span className="absolute inset-0 grid place-items-center">
                <span
                  className={cn(
                    "grid size-14 place-items-center rounded-full",
                    "bg-brand-lime text-brand-night shadow-lg",
                  )}
                >
                  <PlayCircle size={28} aria-hidden />
                </span>
              </span>
            </div>
          </Tile>

          <Tile
            delay={200}
            title="Leaders stay in charge"
            text="Invite members, approve requests, and choose leaders and pastors."
          >
            <ul className="flex flex-col gap-2">
              {LEADER_ACTIONS.map((item) => (
                <li key={item} className={cn(ROW, "text-small")}>
                  <CheckCircle2 size={16} aria-hidden className="text-action" /> {item}
                </li>
              ))}
              <li className={cn("flex items-center gap-2 px-3 text-small", MUTED)}>
                <ShieldCheck size={16} aria-hidden /> Each church sees only its own people
              </li>
            </ul>
          </Tile>

          <Tile
            className="md:col-span-2 xl:col-span-1"
            title="A schedule everyone can follow"
            text="Studies, prayer and services in one calendar, with reminders."
          >
            <ul className="flex flex-col gap-2">
              {SCHEDULE.map((item) => (
                <li key={item.name} className={ROW}>
                  <span className="w-10 text-label font-bold uppercase text-action">
                    {item.day}
                  </span>
                  <span className="flex-1 text-small">{item.name}</span>
                  <span className={cn("inline-flex items-center gap-1 text-small", MUTED)}>
                    <CalendarClock size={13} aria-hidden /> {item.time}
                  </span>
                </li>
              ))}
            </ul>
          </Tile>
        </ul>
      </div>
    </section>
  );
}
