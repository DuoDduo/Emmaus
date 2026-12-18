import type { SessionKind } from "@emmaus/shared";

/** How each kind of session is named on screen. */
export const KIND_LABELS: Record<SessionKind, string> = {
  study: "Video study",
  voice: "Voice room",
  livestream: "Livestream",
};
