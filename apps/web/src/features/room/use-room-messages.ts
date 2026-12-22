"use client";

import { decodeMessage, encodeMessage, type RealtimeMessage } from "@emmaus/shared";
import { hasRole, ORG_ROLES, type OrgRole } from "@emmaus/shared";
import { useDataChannel } from "@livekit/components-react";
import type { Participant } from "livekit-client";
import { useCallback } from "react";

/**
 * Whether the sender's room token says they lead (leader, pastor, admin or owner). The API
 * writes the role into each token's metadata, and people cannot change it, so a member or
 * a guest cannot put a passage on everyone's screen by sending the message themselves.
 */
export function canLead(participant: Participant | undefined): boolean {
  if (!participant?.metadata) return false;
  try {
    const role = (JSON.parse(participant.metadata) as { role?: unknown }).role;
    return ORG_ROLES.includes(role as OrgRole) && hasRole(role as OrgRole, "leader");
  } catch {
    return false;
  }
}

/**
 * Sends and receives Emmaus room messages (Bible moves, quiz questions...)
 * over LiveKit's data channel. Invalid messages are ignored. The second argument
 * to `onMessage` is the sender's LiveKit identity, when LiveKit gives one, and the third is
 * the sender themselves (name and role), when they are still in the room.
 *
 * Must be used inside <LiveKitRoom>.
 */
export function useRoomMessages(
  onMessage?: (
    message: RealtimeMessage,
    from: string | undefined,
    sender: Participant | undefined,
  ) => void,
) {
  const { send } = useDataChannel((received) => {
    const message = decodeMessage(received.payload);
    if (message) onMessage?.(message, received.from?.identity, received.from);
  });

  const broadcast = useCallback(
    (message: RealtimeMessage) => send(encodeMessage(message), { reliable: true }),
    [send],
  );

  return { broadcast };
}
