import { AudioSession } from "@livekit/react-native";
import { requireOptionalNativeModule } from "expo";
import { useCallback, useEffect, useState } from "react";
import { AppState, Platform } from "react-native";

const playback =
  Platform.OS === "android"
    ? requireOptionalNativeModule<{
        start: () => boolean;
        setMicrophone: (on: boolean) => boolean;
        stop: () => boolean;
      }>("EmmausRoomPlayback")
    : null;

/** Says in the phone's notification whether the microphone is on, which is what lets it
 * carry on when the phone locks. Without it speaking still works with Emmaus open. */
export function keepMicrophone(on: boolean): void {
  try {
    playback?.setMicrophone(on);
  } catch {
    /* Android may refuse a change while the app is in the background. */
  }
}

// Serialize native session changes across rapid room exits and React effect remounts.
let sessionWork: Promise<void> = Promise.resolve();
function enqueueSession(action: () => Promise<void>): Promise<void> {
  const next = sessionWork.then(action);
  sessionWork = next.catch(() => undefined);
  return next;
}

/** Listening stays alive with the room. Microphone consent is managed separately. */
export function useRoomAudio(enabled: boolean) {
  const [note, setNote] = useState<string>();
  useEffect(() => {
    if (!enabled) return;
    setNote(undefined);
    let active = true;
    let serviceStarted = false;
    let serviceFailed = false;
    const startService = () => {
      if (Platform.OS !== "android" || serviceStarted) return;
      try {
        serviceStarted = Boolean(playback?.start());
      } catch {
        serviceStarted = false;
      }
      if (!serviceStarted) {
        serviceFailed = true;
        setNote(
          "Background listening is unavailable in this build. Keep Emmaus open or update the app.",
        );
      } else if (serviceFailed) {
        serviceFailed = false;
        setNote(undefined);
      }
    };
    startService();
    void enqueueSession(() => AudioSession.startAudioSession()).catch(() => {
      if (active)
        setNote("Audio could not start. Check your device audio settings and rejoin if needed.");
    });
    // Android only permits starting this service while the app is eligible. Retry on return.
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" && !serviceStarted) startService();
    });
    return () => {
      active = false;
      subscription.remove();
      if (serviceStarted) {
        try {
          playback?.stop();
        } catch {
          /* The OS may already have stopped the service. */
        }
      }
      void enqueueSession(() => AudioSession.stopAudioSession()).catch(() => undefined);
    };
  }, [enabled]);
  const resume = useCallback(() => enqueueSession(() => AudioSession.startAudioSession()), []);
  return { note, resume };
}
