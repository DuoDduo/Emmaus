"use client";

import {
  MediaDeviceMenu,
  useLocalParticipant,
  useLocalParticipantPermissions,
  useRoomContext,
} from "@livekit/components-react";
import { Video, VideoOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** Camera capture starts only from this button, and stays as the person left it. */
export function CameraControl() {
  const room = useRoomContext();
  const { isCameraEnabled } = useLocalParticipant();
  const permissions = useLocalParticipantPermissions();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const generation = useRef(0);
  const pending = useRef(false);

  // Leaving the room is the only thing that turns the camera off for someone.
  useEffect(
    () => () => {
      generation.current += 1;
      if (room.localParticipant.isCameraEnabled) {
        void room.localParticipant.setCameraEnabled(false).catch(() => undefined);
      }
    },
    [room],
  );

  const sources = permissions?.canPublishSources ?? [];
  const allowed = Boolean(
    permissions && permissions.canPublish !== false && (!sources.length || sources.includes(1)),
  );
  async function toggle() {
    if (pending.current) return;
    pending.current = true;
    const current = generation.current;
    setBusy(true);
    setError(undefined);
    try {
      await room.localParticipant.setCameraEnabled(!isCameraEnabled);
      if (current !== generation.current) {
        await room.localParticipant.setCameraEnabled(false);
      }
    } catch (cause) {
      const name = cause instanceof Error ? cause.name : "";
      setError(
        name === "NotAllowedError" || name === "PermissionDeniedError"
          ? "Camera access was denied. Allow it in your browser settings and try again."
          : "Your camera could not be updated. Check your device and connection.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  if (!allowed && !isCameraEnabled) return null;
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={busy}
          aria-pressed={isCameraEnabled}
          onClick={() => void toggle()}
          className="flex min-h-11 items-center gap-2 rounded-input bg-chip px-3 text-small font-semibold"
        >
          {isCameraEnabled ? <Video size={18} aria-hidden /> : <VideoOff size={18} aria-hidden />}
          {busy ? "Updating camera…" : isCameraEnabled ? "Camera on" : "Camera off"}
        </button>
        {isCameraEnabled && (
          <div className="lk-button-group-menu">
            <MediaDeviceMenu kind="videoinput" aria-label="Choose a camera" />
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className="text-small text-text-2">
          {error}
        </p>
      )}
    </div>
  );
}
