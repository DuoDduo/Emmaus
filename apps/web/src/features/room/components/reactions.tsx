"use client";

import { useDataChannel } from "@livekit/components-react";
import { useCallback, useRef, useState } from "react";
import { cn } from "@/lib/cn";

/** Sent to everyone in the room over LiveKit's data channel; nothing is stored. */
const TOPIC = "emmaus.reaction";
const REACTIONS = ["🙏", "❤️", "👏", "🙌", "🔥", "😂"] as const;
const SHOW_FOR_MS = 4000;

interface Floating {
  id: number;
  emoji: string;
  name: string;
  left: number;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Rises and fades, then removes itself (Web Animations: no stylesheet needed). */
function rise(element: HTMLElement | null) {
  element?.animate(
    [
      { transform: "translateY(0)", opacity: 1 },
      { transform: "translateY(-220px)", opacity: 0 },
    ],
    { duration: SHOW_FOR_MS, easing: "ease-out", fill: "forwards" },
  );
}

/** A row of reaction buttons, and the reactions floating up over the video. */
export function Reactions() {
  const [floating, setFloating] = useState<Floating[]>([]);
  const nextId = useRef(0);

  const show = useCallback((emoji: string, name: string) => {
    const id = nextId.current++;
    const left = 10 + Math.random() * 70;
    setFloating((all) => [...all.slice(-30), { id, emoji, name, left }]);
    window.setTimeout(() => setFloating((all) => all.filter((r) => r.id !== id)), SHOW_FOR_MS);
  }, []);

  const { send } = useDataChannel(TOPIC, (message) => {
    const emoji = decoder.decode(message.payload);
    if (!(REACTIONS as readonly string[]).includes(emoji)) return;
    show(emoji, message.from?.name || "Someone");
  });

  function react(emoji: string) {
    show(emoji, "You");
    void send(encoder.encode(emoji), { reliable: false, topic: TOPIC });
  }

  return (
    <>
      <div aria-live="polite" className="pointer-events-none absolute inset-0 overflow-hidden">
        {floating.map((reaction) => (
          <span
            key={reaction.id}
            ref={rise}
            className="absolute bottom-24 flex flex-col items-center"
            style={{ left: `${reaction.left}%` }}
          >
            <span className="text-4xl" aria-hidden>
              {reaction.emoji}
            </span>
            <span className="rounded-full bg-black/60 px-2 text-xs text-white">
              {reaction.name}
            </span>
          </span>
        ))}
      </div>
      <div
        role="group"
        aria-label="Send a reaction"
        className={cn(
          "absolute bottom-[4.25rem] left-1/2 flex -translate-x-1/2 gap-0.5 sm:gap-1",
          "rounded-full bg-black/60 p-1",
        )}
      >
        {REACTIONS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => react(emoji)}
            className={cn(
              "grid size-8 place-items-center rounded-full text-lg sm:size-10 sm:text-xl",
              "hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white",
            )}
            aria-label={`React with ${emoji}`}
          >
            {emoji}
          </button>
        ))}
      </div>
    </>
  );
}
