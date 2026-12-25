import type { RoomOptions } from "livekit-client";

/**
 * Keeps video light for phones and for the bill, and voices loud enough to hear:
 * - adaptiveStream: each person receives only the video size their screen shows, and
 *   nothing for tiles that are off screen.
 * - dynacast: a camera stops sending sizes nobody is watching.
 * - webAudioMix: voices play through the browser's audio mixer, so the room's speaker
 *   volume (see SpeakerVolumeButton) can turn people up past 100%.
 * Microphones already have automatic gain, echo cancelling and noise suppression on
 * (LiveKit's defaults).
 */
export const ROOM_OPTIONS: RoomOptions = {
  adaptiveStream: true,
  dynacast: true,
  webAudioMix: true,
  publishDefaults: { stopMicTrackOnMute: true },
};

/** How often the room re-reads chat, hands and questions as a safety net. Changes
 * normally arrive at once through `room.refresh` messages, so this can be slow. */
export const ROOM_FALLBACK_POLL_MS = 60_000;
