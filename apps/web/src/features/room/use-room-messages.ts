"use client";

import { decodeMessage, encodeMessage, type RealtimeMessage } from "@emmaus/shared";
import { useDataChannel } from "@livekit/components-react";
import { useCallback } from "react";

/**
 * Sends and receives Emmaus room messages (Bible moves, quiz questions...)
 * over LiveKit's data channel. Invalid messages are ignored. The second argument
 * to `onMessage` is the sender's LiveKit identity, when LiveKit gives one.
 *
 * Must be used inside <LiveKitRoom>.
 */
export function useRoomMessages(
  onMessage?: (message: RealtimeMessage, from: string | undefined) => void,
) {
  const { send } = useDataChannel((received) => {
    const message = decodeMessage(received.payload);
    if (message) onMessage?.(message, received.from?.identity);
  });

  const broadcast = useCallback(
    (message: RealtimeMessage) => send(encodeMessage(message), { reliable: true }),
    [send],
  );

  return { broadcast };
}
