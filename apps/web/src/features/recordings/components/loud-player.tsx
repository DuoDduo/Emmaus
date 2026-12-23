"use client";

import { useEffect, useId, useRef, useState, type RefObject } from "react";

const STORAGE_KEY = "emmaus.recordingLoudness";
/** Percent. People often speak far from the microphone, so recordings start louder. */
const DEFAULT = 200;
const MIN = 100;
const MAX = 400;

function saved(): number {
  try {
    const value = Number(window.localStorage.getItem(STORAGE_KEY));
    return value >= MIN && value <= MAX ? value : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

/**
 * Plays a recording, louder than it was saved when needed. Sound goes through the browser's
 * mixer, with a limiter after the boost so loud moments do not crackle. The browser allows
 * that only when storage names this website in its CORS rule (docs/go-live.md). Without it
 * the recording still plays, at its own loudness, and the loudness slider is left out.
 */
export function LoudPlayer({
  player,
  url,
  isAudio,
}: {
  player: RefObject<HTMLMediaElement | null>;
  url: string;
  isAudio: boolean;
}) {
  const [canBoost, setCanBoost] = useState(true);
  const [percent, setPercent] = useState(saved);
  const mixer = useRef<{ context: AudioContext; gain: GainNode } | null>(null);
  const sliderId = useId();

  useEffect(
    () => () => {
      void mixer.current?.context.close();
      mixer.current = null;
    },
    [],
  );

  /** Built on the first play: browsers keep the mixer silent until someone presses a key. */
  function connect() {
    if (!canBoost || !player.current) return;
    if (!mixer.current) {
      const context = new AudioContext();
      const gain = context.createGain();
      gain.gain.value = percent / 100;
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -6;
      limiter.knee.value = 6;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.25;
      context.createMediaElementSource(player.current).connect(gain);
      gain.connect(limiter).connect(context.destination);
      mixer.current = { context, gain };
    }
    void mixer.current.context.resume();
  }

  function choose(next: number) {
    setPercent(next);
    if (mixer.current) mixer.current.gain.gain.value = next / 100;
    try {
      window.localStorage.setItem(STORAGE_KEY, String(next));
    } catch {
      // Private browsing: the choice lasts until the page closes.
    }
  }

  const props = {
    ref: (node: HTMLMediaElement | null) => {
      player.current = node;
    },
    src: url,
    crossOrigin: canBoost ? ("anonymous" as const) : undefined,
    controls: true,
    autoPlay: true,
    onPlay: connect,
    onError: () => {
      if (!mixer.current) setCanBoost(false);
    },
  };
  // A new element when boosting is not allowed, so the file loads again the plain way.
  const key = canBoost ? "boost" : "plain";

  return (
    <div className="flex flex-col gap-3">
      {isAudio ? (
        <audio key={key} {...props} className="w-full" />
      ) : (
        <video key={key} {...props} className="aspect-video w-full rounded-input bg-black" />
      )}
      {canBoost && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small">
          <label htmlFor={sliderId} className="font-semibold">
            Loudness: {percent}%
          </label>
          <input
            id={sliderId}
            type="range"
            min={MIN}
            max={MAX}
            step={25}
            value={percent}
            onChange={(event) => choose(Number(event.target.value))}
            className="min-w-40 flex-1 accent-current"
          />
        </div>
      )}
    </div>
  );
}
