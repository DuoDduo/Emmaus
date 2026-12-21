"use client";

import { CheckCircle2, Clock } from "lucide-react";
import { cn } from "@/lib/cn";

interface Props {
  reference: string;
  /** People in the room whose screen now shows the passage. */
  seen: number;
  /** Everyone else in the room right now. */
  total: number;
}

/**
 * The leader's sign that "Show everyone" worked: which passage went out, and how many
 * people in the room have it on screen so far.
 */
export function ShownToEveryone({ reference, seen, total }: Props) {
  const everyone = total > 0 && seen >= total;
  const line =
    total === 0
      ? "Nobody else is in the room yet. People who join get it automatically."
      : everyone
        ? `On everyone's screen (${total} of ${total}).`
        : `On ${seen} of ${total} screens so far.`;

  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-2 rounded-input px-3 py-2 text-small",
        everyone ? "bg-chip text-success" : "bg-chip text-text",
      )}
    >
      {everyone ? (
        <CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden />
      ) : (
        <Clock size={16} className="mt-0.5 shrink-0" aria-hidden />
      )}
      <span>
        <span className="font-semibold">Showing {reference} to everyone.</span> {line}
      </span>
    </div>
  );
}
