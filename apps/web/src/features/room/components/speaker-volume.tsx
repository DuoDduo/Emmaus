"use client";

import {
  RoomAudioRenderer,
  StartAudio,
  useAudioPlayback,
  useRoomContext,
} from "@livekit/components-react";
import { ConnectionState } from "livekit-client";
import { Volume1, Volume2 } from "lucide-react";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui";
import { cn } from "@/lib/cn";

const STORAGE_KEY = "emmaus.speakerVolume";
/** Percent. Voices come in quiet on many phones, so rooms start a little louder. */
const DEFAULT = 150;
const MIN = 50;
const MAX = 300;
const listeners = new Set<() => void>();

function read(): number {
  try {
    const saved = Number(window.localStorage.getItem(STORAGE_KEY));
    return saved >= MIN && saved <= MAX ? saved : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/**
 * How loud other people sound in a room, as a percent (50 to 300), kept on this device.
 * Rooms play audio through the browser's audio mixer (ROOM_OPTIONS.webAudioMix), which
 * is what lets this go above 100%.
 */
export function useSpeakerVolume(): [number, (percent: number) => void] {
  const percent = useSyncExternalStore(subscribe, read, () => DEFAULT);
  function set(next: number) {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(next));
    } catch {
      // Private browsing: the setting lasts until the page closes.
    }
    listeners.forEach((listener) => listener());
  }
  return [percent, set];
}

/** The volume to hand LiveKit's audio renderer (1 is the voice as it arrived). */
export function useSpeakerGain(): number {
  return useSpeakerVolume()[0] / 100;
}

/**
 * A speaker button in the room's title bar that opens a volume slider, so people who can
 * barely hear can turn everyone up without leaving the room.
 */
export function SpeakerVolumeButton() {
  const [percent, setPercent] = useSpeakerVolume();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const sliderId = useId();

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const Icon = percent > 100 ? Volume2 : Volume1;
  return (
    <div ref={box} className="relative">
      <Button
        size="sm"
        variant="secondary"
        aria-expanded={open}
        aria-label={`Speaker volume, ${percent}%`}
        onClick={() => setOpen((was) => !was)}
      >
        <Icon size={16} aria-hidden />
        <span className="max-sm:sr-only">{percent}%</span>
      </Button>
      {open && (
        <div
          className={cn(
            "absolute right-0 top-full z-50 mt-2 flex w-64 flex-col gap-2 rounded-card border",
            "border-line bg-surface p-3 text-text shadow-lg",
          )}
        >
          <label htmlFor={sliderId} className="text-small font-semibold">
            How loud others sound: {percent}%
          </label>
          <input
            id={sliderId}
            type="range"
            min={MIN}
            max={MAX}
            step={10}
            value={percent}
            onChange={(event) => setPercent(Number(event.target.value))}
            className="w-full accent-current"
          />
          <p className="text-small text-text-2">
            Still quiet on a phone? Press your phone&apos;s volume up button while you are in the
            room.
          </p>
        </div>
      )}
    </div>
  );
}

/** The voice layout's audio, at this person's speaker volume. Must be inside <LiveKitRoom>. */
export function RoomVoiceAudio() {
  return <RoomAudioRenderer volume={useSpeakerGain()} />;
}

/** A button shown only when the browser held back the room's sound until a tap. */
export function RoomStartAudio() {
  const room = useRoomContext();
  const { canPlayAudio } = useAudioPlayback();
  const [needsResume, setNeedsResume] = useState(false);
  const previouslyAllowed = useRef(false);
  useEffect(() => {
    if (canPlayAudio) previouslyAllowed.current = true;
  }, [canPlayAudio]);
  useEffect(() => {
    // Keep the room and its audio renderer mounted while hidden. On return, ask
    // LiveKit to resume its output if the browser suspended it.
    const resume = () => {
      if (
        document.visibilityState !== "visible" ||
        !previouslyAllowed.current ||
        room.state !== ConnectionState.Connected
      )
        return;
      void room
        .startAudio()
        .then(() => setNeedsResume(false))
        .catch(() => setNeedsResume(true));
    };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pageshow", resume);
    return () => {
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("pageshow", resume);
    };
  }, [room]);
  useEffect(() => {
    if (!canPlayAudio || !("mediaSession" in navigator) || typeof MediaMetadata === "undefined")
      return;
    const metadata = new MediaMetadata({ title: "Emmaus live room" });
    navigator.mediaSession.metadata = metadata;
    return () => {
      if (navigator.mediaSession.metadata === metadata) navigator.mediaSession.metadata = null;
    };
  }, [canPlayAudio]);
  if (needsResume) {
    return (
      <button
        type="button"
        className="absolute bottom-20 left-1/2 z-30 -translate-x-1/2 rounded-pill bg-chip px-4 py-2"
        onClick={() =>
          void room
            .startAudio()
            .then(() => setNeedsResume(false))
            .catch(() => setNeedsResume(true))
        }
      >
        Tap to resume room sound
      </button>
    );
  }
  return (
    <StartAudio
      label="Tap to turn on sound"
      className="absolute bottom-20 left-1/2 z-30 -translate-x-1/2 rounded-pill px-4 py-2"
    />
  );
}
