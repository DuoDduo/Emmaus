"use client";

import type { RaisedHand } from "@emmaus/shared";
import { Hand, X } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Raised hands over the video, in the order they went up, with each person's name, so
 * the host can call on people by name without opening the People tab. Leaders get a
 * button on each name to lower that hand.
 */
export function HandsQueue({
  hands,
  myId,
  onLower,
}: {
  hands: RaisedHand[];
  myId?: string;
  onLower?: (hand: RaisedHand) => void;
}) {
  if (hands.length === 0) return null;
  return (
    <div
      role="status"
      aria-label={`${hands.length} raised ${hands.length === 1 ? "hand" : "hands"}`}
      className="pointer-events-none absolute inset-x-2 top-2 z-10 flex flex-wrap gap-1.5"
    >
      {hands.map((hand, index) => (
        <span
          key={hand.profileId}
          className={cn(
            "pointer-events-auto flex items-center gap-1.5 rounded-pill bg-black/70 py-1 pl-2.5",
            "text-small font-semibold text-white shadow",
            onLower ? "pr-1" : "pr-2.5",
          )}
        >
          <Hand size={14} aria-hidden className="text-[var(--em-lime)]" />
          <span>
            {index + 1}. {hand.profileId === myId ? "You" : hand.displayName}
          </span>
          {onLower && (
            <button
              type="button"
              onClick={() => onLower(hand)}
              aria-label={`Lower ${hand.displayName}'s hand`}
              className="grid size-6 place-items-center rounded-full hover:bg-white/20"
            >
              <X size={14} aria-hidden />
            </button>
          )}
        </span>
      ))}
    </div>
  );
}
