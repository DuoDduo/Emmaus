import { Asterisk } from "lucide-react";
import { cn } from "@/lib/cn";

const ITEMS = [
  "Bible studies",
  "Prayer rooms",
  "Sunday livestreams",
  "Shared Bible",
  "Live quizzes",
  "Recordings",
  "Reminders",
];

/** A lime band of everything Emmaus does, scrolling slowly. Still for reduced-motion users. */
export function Marquee() {
  // Drawn twice so the loop has no gap; the copy is hidden from screen readers.
  const row = (hidden: boolean) => (
    <ul aria-hidden={hidden || undefined} className="flex shrink-0 items-center gap-8 pr-8">
      {ITEMS.map((item) => (
        <li key={item} className="flex items-center gap-8 whitespace-nowrap">
          <span className="font-display text-h2">{item}</span>
          <Asterisk aria-hidden size={26} />
        </li>
      ))}
    </ul>
  );
  return (
    <div
      className={cn(
        "overflow-hidden border-y border-brand-forest/10",
        "bg-brand-lime py-4 text-brand-night",
      )}
    >
      <div
        className={cn(
          "flex w-max animate-marquee",
          "hover:[animation-play-state:paused]",
          "motion-reduce:animate-none",
        )}
      >
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}
