"use client";

import {
  MediaDeviceMenu,
  useConnectionState,
  useLocalParticipant,
  useLocalParticipantPermissions,
  useRoomContext,
} from "@livekit/components-react";
import { ConnectionState, RoomEvent } from "livekit-client";
import { Mic, MicOff } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { MicrophonePrivacy } from "@emmaus/shared";
import { canUseMic } from "../mic-access";

function microphoneError(error: unknown): string {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
    return "Microphone access was denied. Allow it in your browser or device settings, then try again.";
  }
  if (name === "NotFoundError" || name === "NotReadableError" || name === "DevicesNotFoundError") {
    return "Your microphone is unavailable. Check your audio device and try again.";
  }
  return "Your microphone could not be started. Check your connection and audio device, then try again.";
}

/** One controller per room. Track state comes from LiveKit; only a button press can activate it. */
export function MicrophoneControl({ livestream = false }: { livestream?: boolean }) {
  const room = useRoomContext();
  const connection = useConnectionState();
  const { localParticipant, isMicrophoneEnabled } = useLocalParticipant();
  const permissions = useLocalParticipantPermissions();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();
  const pending = useRef(false);
  const previousAccess = useRef<boolean | undefined>(undefined);
  const privacy = useMemo(
    () =>
      new MicrophonePrivacy({
        canActivate: () =>
          room.state === ConnectionState.Connected &&
          Boolean(
            room.localParticipant.permissions && canUseMic(room.localParticipant.permissions),
          ),
        setEnabled: (enabled) => room.localParticipant.setMicrophoneEnabled(enabled),
      }),
    [room],
  );

  useEffect(() => {
    function stop() {
      void privacy
        .silence()
        .catch(() =>
          setMessage("Could not confirm the microphone is off. Leave the room if it remains on."),
        );
    }
    function permissionChanged() {
      if (!room.localParticipant.permissions || !canUseMic(room.localParticipant.permissions))
        stop();
    }
    // Another tab or a short network drop must not cut off someone who is speaking.
    room.on(RoomEvent.Disconnected, stop);
    room.on(RoomEvent.ParticipantPermissionsChanged, permissionChanged);
    window.addEventListener("pagehide", stop);
    return () => {
      room.off(RoomEvent.Disconnected, stop);
      room.off(RoomEvent.ParticipantPermissionsChanged, permissionChanged);
      window.removeEventListener("pagehide", stop);
      void privacy.silence().catch(() => undefined);
    };
  }, [privacy, room]);

  const allowed = Boolean(permissions && canUseMic(permissions));
  useEffect(() => {
    if (!permissions) return;
    if (previousAccess.current !== undefined && previousAccess.current !== allowed) {
      setMessage(
        allowed
          ? "A host allowed you to speak. Turn on your microphone when you are ready."
          : "A host removed your microphone access.",
      );
    }
    previousAccess.current = allowed;
  }, [allowed, permissions]);
  async function toggle() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage(undefined);
    try {
      if (localParticipant.isMicrophoneEnabled) await privacy.silence();
      else await privacy.activateFromUser();
    } catch (error) {
      setMessage(microphoneError(error));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-pressed={isMicrophoneEnabled}
          disabled={
            busy ||
            ((!allowed || connection !== ConnectionState.Connected) && !isMicrophoneEnabled)
          }
          onClick={() => void toggle()}
          className="flex min-h-11 items-center justify-center gap-2 rounded-input border border-white/30 px-3 py-2 text-small font-semibold text-white disabled:opacity-60"
        >
          {isMicrophoneEnabled ? <Mic size={18} aria-hidden /> : <MicOff size={18} aria-hidden />}
          {busy
            ? "Updating microphone…"
            : isMicrophoneEnabled
              ? "Mic on · Turn off"
              : connection !== ConnectionState.Connected
                ? "Mic off · Connect to speak"
                : allowed
                  ? "Mic off · Turn on"
                  : "Mic off · Permission required"}
        </button>
        {isMicrophoneEnabled && (
          <div className="lk-button-group-menu">
            <MediaDeviceMenu kind="audioinput" aria-label="Choose a microphone" />
          </div>
        )}
      </div>
      {!allowed && (
        <p className="text-small text-white/80">
          {livestream
            ? "Audience microphones are unavailable in a livestream."
            : "A host must allow you to speak. You choose when to turn on your mic."}
        </p>
      )}
      {message && (
        <p role="alert" className="text-small text-white">
          {message}
        </p>
      )}
    </div>
  );
}
