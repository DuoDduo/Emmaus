"use client";

import { offsetFor, positionAt } from "@emmaus/shared";
import { useCallback, useEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";
import { useSharedScripture } from "./shared-scripture";

const SCROLL_KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);

/**
 * Keeps a scrolling box of Scripture (<ScriptureText> inside it) with the presenter. The
 * presenter's own scrolling is shared; everyone who follows is moved to the same verse. A
 * person who scrolls by hand stops following, so the page never pulls away from them.
 * `ready` is true once the words are on screen.
 */
export function useFollowScroll(ready: boolean) {
  const { presenting, viewing, following, stopFollowing, leader, moved } = useSharedScripture();
  const box = useRef<HTMLDivElement>(null);
  const reference = viewing?.reference;

  /** Where each verse starts now, in the box's own scroll distance. */
  const measure = useCallback(() => {
    const element = box.current;
    if (!element) return { tops: [], end: 0 };
    const from = element.getBoundingClientRect().top - element.scrollTop;
    const lines = [...element.querySelectorAll("[data-line]")].map((line) =>
      line.getBoundingClientRect(),
    );
    return { tops: lines.map((line) => line.top - from), end: (lines.at(-1)?.bottom ?? 0) - from };
  }, []);

  const goToLeader = useCallback(
    (smooth: boolean) => {
      const element = box.current;
      if (!element || !reference) return;
      const position = leader.get(reference);
      const { tops, end } = measure();
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      element.scrollTo({
        top: position ? offsetFor(position, tops, end) : 0,
        behavior: smooth && !still ? "smooth" : "instant",
      });
    },
    [leader, measure, reference],
  );

  // The words appeared, the passage changed, or this person came back to the presenter. The
  // presenter's own place is put back too, after they hid the passage for a moment.
  useEffect(() => {
    if (ready && (following || presenting)) goToLeader(false);
  }, [ready, following, presenting, goToLeader]);

  useEffect(() => {
    if (!ready || !following) return;
    const off = leader.subscribe(() => goToLeader(true));
    const again = () => goToLeader(false);
    window.addEventListener("resize", again);
    return () => {
      off();
      window.removeEventListener("resize", again);
    };
  }, [ready, following, leader, goToLeader]);

  function byHand() {
    const element = box.current;
    if (!following || !element || element.scrollHeight <= element.clientHeight) return;
    stopFollowing();
  }

  return {
    ref: box,
    // Focusable, so the keyboard can scroll it.
    tabIndex: 0,
    onScroll: () => {
      if (!presenting || !ready) return;
      moved(() => {
        if (!box.current) return null;
        const { tops, end } = measure();
        return positionAt(box.current.scrollTop, tops, end);
      });
    },
    onWheel: byHand,
    onTouchMove: byHand,
    onKeyDown: (event: KeyboardEvent) => {
      if (SCROLL_KEYS.has(event.key)) byHand();
    },
    // The scroll bar is the part of the box beyond the room it leaves for the words.
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      if (event.target !== event.currentTarget) return;
      if (event.nativeEvent.offsetX >= event.currentTarget.clientWidth) byHand();
    },
  };
}
