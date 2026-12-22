import type { RoomOptions } from "livekit-client";

/**
 * Keeps video light for phones and for the bill:
 * - adaptiveStream: each person receives only the video size their screen shows, and
 *   nothing for tiles that are off screen.
 * - dynacast: a camera stops sending sizes nobody is watching.
 */
export const ROOM_OPTIONS: RoomOptions = {
  adaptiveStream: true,
  dynacast: true,
};

/** How often the room re-reads chat, hands and questions as a safety net. Changes
 * normally arrive at once through `room.refresh` messages, so this can be slow. */
export const ROOM_FALLBACK_POLL_MS = 60_000;
