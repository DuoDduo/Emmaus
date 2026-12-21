"use client";

import { useLocalParticipant } from "@livekit/components-react";
import { Hand } from "lucide-react";
import { Button } from "@/components/ui";
import { useHands, useSetHand } from "../room-api";
import { useRoomMessages } from "../use-room-messages";

/**
 * Raise or lower your hand, always in view in the room's title bar. The queue
 * itself (and lowering others' hands) stays in the People tab.
 * Must be inside <LiveKitRoom>.
 */
export function RaiseHandButton({ sessionId }: { sessionId: string }) {
  const { localParticipant } = useLocalParticipant();
  const { broadcast } = useRoomMessages();
  const hands = useHands(sessionId);
  const setHand = useSetHand(sessionId);
  const up = hands.data?.some((hand) => hand.profileId === localParticipant.identity) ?? false;

  return (
    <Button
      size="sm"
      variant={up ? "primary" : "secondary"}
      aria-pressed={up}
      disabled={setHand.isPending || hands.isPending}
      title={setHand.isError ? setHand.error.message : undefined}
      onClick={() =>
        setHand.mutate(!up, {
          onSuccess: () => broadcast({ type: "room.refresh", what: "hands" }),
        })
      }
    >
      <Hand size={16} aria-hidden />
      <span className="max-sm:sr-only">{up ? "Lower hand" : "Raise hand"}</span>
    </Button>
  );
}
