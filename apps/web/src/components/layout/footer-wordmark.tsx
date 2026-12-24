"use client";

import { useEffect, useRef, type PointerEvent } from "react";
import { cn } from "@/lib/cn";

const LETTERS = [..."emmaus"];
/** How far the letter under the pointer rises, as a share of the word's height. */
const LIFT = 0.36;
/** How wide the hill is, as a share of the word's width. */
const SPREAD = 0.16;
/** How long the first wave takes to cross the word. */
const WAVE_MS = 1800;

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The large name that closes every page. Letters near the pointer (or a finger) rise in a
 * smooth hill and settle back when it leaves. One wave runs across when the word first
 * comes into view, so it is seen on phones too. The colour also moves by itself, from lime to
 * forest and back to the pale original. Still for people who ask for less motion.
 */
export function FooterWordmark() {
  const word = useRef<HTMLParagraphElement>(null);
  const frame = useRef(0);

  /** Puts the top of the hill at `x` (0 to 1 across the word); null flattens it. */
  function lift(x: number | null) {
    const box = word.current;
    if (!box) return;
    for (const letter of box.querySelectorAll<HTMLElement>("span")) {
      const middle = (letter.offsetLeft + letter.offsetWidth / 2) / box.offsetWidth;
      const height = x === null ? 0 : Math.exp(-(((middle - x) / SPREAD) ** 2));
      letter.style.transform = `translateY(${-height * LIFT * box.offsetHeight}px)`;
    }
  }

  useEffect(() => {
    const box = word.current;
    if (!box || calm() || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        const start = performance.now();
        const step = (now: number) => {
          const done = (now - start) / WAVE_MS;
          // Starts and ends off the word, so the first and last letters rise fully too.
          lift(done < 1 ? done * 1.6 - 0.3 : null);
          if (done < 1) frame.current = requestAnimationFrame(step);
        };
        frame.current = requestAnimationFrame(step);
      },
      { threshold: 0.5 },
    );
    observer.observe(box);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame.current);
    };
  }, []);

  function follow(event: PointerEvent<HTMLParagraphElement>) {
    if (calm()) return;
    cancelAnimationFrame(frame.current);
    const box = event.currentTarget.getBoundingClientRect();
    lift((event.clientX - box.left) / box.width);
  }

  function settle() {
    cancelAnimationFrame(frame.current);
    lift(null);
  }

  return (
    <div aria-hidden className="flex justify-center pt-[6vw]">
      <p
        ref={word}
        onPointerMove={follow}
        onPointerDown={follow}
        onPointerLeave={settle}
        onPointerCancel={settle}
        className={cn(
          "relative cursor-default select-none whitespace-nowrap pb-[0.14em]",
          "font-display text-[22vw] font-semibold leading-[0.8]",
        )}
      >
        {LETTERS.map((letter, index) => (
          <span
            key={index}
            // The colour passes from letter to letter.
            style={{ animationDelay: `${index * 0.25}s` }}
            className={cn(
              "emmaus-wordmark-letter inline-block transition-transform duration-500",
              "ease-[cubic-bezier(0.22,1.4,0.36,1)]",
            )}
          >
            {letter}
          </span>
        ))}
      </p>
    </div>
  );
}
