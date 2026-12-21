"use client";

import { useLocalParticipant } from "@livekit/components-react";
import { useHands, useLowerHand } from "../room-api";
import { useIsLeader } from "../use-is-leader";
import { useRoomMessages } from "../use-room-messages";
import { HandsQueue } from "./hands-queue";

/** The room's raised hands over the video, by name; leaders can lower each one. Must be
 * inside <LiveKitRoom>. */
export function RoomHands({ sessionId }: { sessionId: string }) {
  const isLeader = useIsLeader();
  const { localParticipant } = useLocalParticipant();
  const hands = useHands(sessionId);
  const lower = useLowerHand(sessionId);
  const { broadcast } = useRoomMessages();
  return (
    <HandsQueue
      hands={hands.data ?? []}
      myId={localParticipant.identity}
      onLower={
        isLeader
          ? (hand) =>
              lower.mutate(hand.profileId, {
                onSuccess: () => broadcast({ type: "room.refresh", what: "hands" }),
              })
          : undefined
      }
    />
  );
}
