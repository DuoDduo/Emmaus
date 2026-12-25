import { MicrophonePrivacy } from "@emmaus/shared";
import {
  useConnectionState,
  useLocalParticipant,
  useLocalParticipantPermissions,
  useRoomContext,
} from "@livekit/react-native";
import { ConnectionState, RoomEvent } from "livekit-client";
import { useEffect, useMemo, useRef, useState } from "react";
import { whileStarting } from "./device-start";
import { mayUse } from "./messages";
import { keepMicrophone } from "./room-audio";

/** Native lifecycle adapter. Track state comes from LiveKit, never from a saved preference. */
export function useMicrophone(onProblem: (message: string | undefined) => void) {
  const room = useRoomContext();
  const connection = useConnectionState();
  const { isMicrophoneEnabled } = useLocalParticipant();
  const permissions = useLocalParticipantPermissions();
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const previousAccess = useRef<boolean | undefined>(undefined);
  const privacy = useMemo(
    () =>
      new MicrophonePrivacy({
        canActivate: () =>
          room.state === ConnectionState.Connected &&
          Boolean(
            room.localParticipant.permissions &&
            mayUse("microphone", room.localParticipant.permissions),
          ),
        setEnabled: (enabled) => room.localParticipant.setMicrophoneEnabled(enabled),
      }),
    [room],
  );

  useEffect(() => {
    const stop = () => {
      void privacy
        .silence()
        .catch(() =>
          onProblem("Could not confirm the microphone is off. Leave the room if it remains on."),
        );
    };
    const permissionChanged = () => {
      if (
        !room.localParticipant.permissions ||
        !mayUse("microphone", room.localParticipant.permissions)
      )
        stop();
    };
    // A locked phone, another app or a short network drop must not cut off a speaker.
    room.on(RoomEvent.Disconnected, stop);
    room.on(RoomEvent.ParticipantPermissionsChanged, permissionChanged);
    return () => {
      room.off(RoomEvent.Disconnected, stop);
      room.off(RoomEvent.ParticipantPermissionsChanged, permissionChanged);
      void privacy.silence().catch(() => undefined);
    };
  }, [privacy, room, onProblem]);

  // Android lets a locked phone keep listening to its microphone only while a notification
  // says so.
  const wasOn = useRef(false);
  useEffect(() => {
    if (wasOn.current === isMicrophoneEnabled) return;
    wasOn.current = isMicrophoneEnabled;
    keepMicrophone(isMicrophoneEnabled);
  }, [isMicrophoneEnabled]);

  const allowed = Boolean(permissions && mayUse("microphone", permissions));
  useEffect(() => {
    if (!permissions) return;
    if (previousAccess.current !== undefined && previousAccess.current !== allowed) {
      onProblem(
        allowed
          ? "A host allowed you to speak. Turn on your microphone when you are ready."
          : "A host removed your microphone access.",
      );
    }
    previousAccess.current = allowed;
  }, [allowed, permissions, onProblem]);
  async function toggle() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    onProblem(undefined);
    try {
      if (room.localParticipant.isMicrophoneEnabled) await privacy.silence();
      else await whileStarting(() => privacy.activateFromUser());
    } catch (error) {
      const name = error instanceof Error ? error.name : "";
      onProblem(
        /NotAllowed|Permission|Security/i.test(name)
          ? "Microphone access was denied. Allow Emmaus to use the microphone in your phone's settings, then try again."
          : "Your microphone did not start. Check your audio device and connection, then try again.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return {
    allowed,
    busy,
    connected: connection === ConnectionState.Connected,
    isMicrophoneEnabled,
    toggle,
  };
}
