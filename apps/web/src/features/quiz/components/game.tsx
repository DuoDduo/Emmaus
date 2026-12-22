"use client";

import type { RankedEntry } from "@emmaus/shared";
import { ArrowUp, Crown } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/cn";

/**
 * The look of the quiz game: lettered answer tiles in Emmaus colours, a countdown ring,
 * the board with who moved up, and the winners' podium with confetti.
 */

/** Each answer has its own letter and colour, so people can find it at a glance. */
export const OPTION_STYLES = [
  { letter: "A", tile: "bg-[#1f4030] text-white", bar: "bg-[#1f4030]" },
  { letter: "B", tile: "bg-[#b3541e] text-white", bar: "bg-[#b3541e]" },
  { letter: "C", tile: "bg-[#2b6cb0] text-white", bar: "bg-[#2b6cb0]" },
  { letter: "D", tile: "bg-[#c8f04a] text-[#10231a]", bar: "bg-[#9cc23a]" },
  { letter: "E", tile: "bg-[#6b4fa0] text-white", bar: "bg-[#6b4fa0]" },
  { letter: "F", tile: "bg-[#0f766e] text-white", bar: "bg-[#0f766e]" },
] as const;

/** Seconds left from a start time, ticking four times a second so the ring moves smoothly. */
export function useSecondsLeft(startedAt: number | undefined, seconds: number | undefined) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (startedAt === undefined) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [startedAt]);
  if (startedAt === undefined || seconds === undefined) return { left: 0, fraction: 0 };
  const leftMs = Math.max(0, startedAt + seconds * 1000 - now);
  return { left: Math.ceil(leftMs / 1000), fraction: leftMs / (seconds * 1000) };
}

/** A ring that empties as time runs out, with the seconds in the middle. */
export function CountdownRing({ left, fraction }: { left: number; fraction: number }) {
  const radius = 20;
  const circumference = 2 * Math.PI * radius;
  const urgent = left <= 5;
  return (
    <div className="relative grid size-14 shrink-0 place-items-center" aria-live="off">
      <svg viewBox="0 0 48 48" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="24" cy="24" r={radius} fill="none" strokeWidth="5" className="stroke-line" />
        <circle
          cx="24"
          cy="24"
          r={radius}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - fraction)}
          className={cn(
            "transition-[stroke-dashoffset] duration-200",
            urgent ? "stroke-error" : "stroke-action",
          )}
        />
      </svg>
      <span className={cn("font-display text-title tabular-nums", urgent && "text-error")}>
        {left}
      </span>
      <span className="sr-only">{left} seconds left</span>
    </div>
  );
}

/** "1st", "2nd", "3rd", "4th"… */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

/** The board: place, name, points, and an arrow for anyone who moved up. */
export function RankBoard({ entries, meId }: { entries: RankedEntry[]; meId?: string }) {
  if (entries.length === 0) {
    return <p className="text-small text-text-2">No points yet.</p>;
  }
  return (
    <ol className="flex flex-col gap-1.5">
      {entries.map((entry) => {
        const climbed =
          entry.previousRank !== null && entry.previousRank !== undefined
            ? entry.previousRank - entry.rank
            : 0;
        return (
          <li
            key={entry.profileId}
            className={cn(
              "flex items-center gap-3 rounded-input border border-line bg-surface px-3 py-2",
              entry.profileId === meId && "border-action bg-chip",
              entry.rank === 1 && "border-[#c8f04a]",
            )}
          >
            <span className="w-6 text-center font-display text-title tabular-nums text-text-2">
              {entry.rank === 1 ? (
                <Crown size={18} className="mx-auto text-[#9cc23a]" aria-label="1st" />
              ) : (
                entry.rank
              )}
            </span>
            <span className="min-w-0 flex-1 truncate text-body font-semibold text-text">
              {entry.displayName}
            </span>
            {climbed > 0 && (
              <span className="inline-flex items-center text-small font-semibold text-success">
                <ArrowUp size={14} aria-hidden />
                {climbed}
                <span className="sr-only"> places up</span>
              </span>
            )}
            <span className="text-body font-semibold tabular-nums text-text">
              {entry.points.toLocaleString()}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const CONFETTI_COLOURS = ["#c8f04a", "#1f4030", "#b3541e", "#2b6cb0", "#f4f6f1", "#6b4fa0"];

/** Falling confetti for the end of the quiz. Still for people who ask for less motion. */
export function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 48 }, (_, i) => ({
        left: (i * 37) % 100,
        delay: (i % 12) * 0.12,
        duration: 2.4 + ((i * 7) % 10) / 10,
        colour: CONFETTI_COLOURS[i % CONFETTI_COLOURS.length],
        size: 6 + (i % 4) * 2,
        turn: (i * 47) % 360,
      })),
    [],
  );
  return (
    <div
      aria-hidden
      className="emmaus-confetti pointer-events-none absolute inset-0 overflow-hidden"
    >
      {pieces.map((piece, i) => (
        <span
          key={i}
          style={{
            left: `${piece.left}%`,
            width: piece.size,
            height: piece.size * 0.45,
            background: piece.colour,
            animationDelay: `${piece.delay}s`,
            animationDuration: `${piece.duration}s`,
            transform: `rotate(${piece.turn}deg)`,
          }}
        />
      ))}
    </div>
  );
}

/** The top three on steps of different heights, winner in the middle. */
export function Podium({ entries }: { entries: RankedEntry[] }) {
  const [first, second, third] = entries;
  const steps = [
    { entry: second, height: "h-16", place: 2 },
    { entry: first, height: "h-24", place: 1 },
    { entry: third, height: "h-12", place: 3 },
  ];
  return (
    <div className="flex items-end justify-center gap-2" aria-label="Top three">
      {steps.map(({ entry, height, place }) =>
        entry ? (
          <div key={place} className="flex w-24 flex-col items-center gap-1 sm:w-28">
            {place === 1 && <Crown size={22} className="text-[#9cc23a]" aria-hidden />}
            <span className="max-w-full truncate text-small font-semibold text-text">
              {entry.displayName}
            </span>
            <span className="text-small tabular-nums text-text-2">
              {entry.points.toLocaleString()}
            </span>
            <div
              className={cn(
                "emmaus-podium-step flex w-full items-start justify-center rounded-t-input pt-1",
                "font-display text-title font-semibold",
                height,
                place === 1 ? "bg-[#c8f04a] text-[#10231a]" : "bg-[#1f4030] text-white",
              )}
              style={{ animationDelay: `${(3 - place) * 0.25}s` }}
            >
              {ordinal(place)}
            </div>
          </div>
        ) : (
          <div key={place} className="w-24 sm:w-28" />
        ),
      )}
    </div>
  );
}
