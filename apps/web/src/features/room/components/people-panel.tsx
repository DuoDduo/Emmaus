"use client";

import { useConfirm } from "@/components/ui/dialog-provider";
import { useLocalParticipant, useParticipants } from "@livekit/components-react";
import { Button, Card, CardEyebrow } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import {
  useDecide,
  useHands,
  useLowerHand,
  useParticipantAction,
  useSetHand,
  useWaiting,
} from "../room-api";
import { useIsLeader } from "../use-is-leader";
import { useRoomMessages } from "../use-room-messages";

/**
 * Who is here: the waiting room (leaders), the raised-hand queue, and everyone in
 * the room, with mute and remove for leaders. Identities are profile ids.
 */
export function PeoplePanel({ sessionId }: { sessionId: string }) {
  const isLeader = useIsLeader();
  const participants = useParticipants();
  const { localParticipant } = useLocalParticipant();
  const { broadcast } = useRoomMessages();
  const waiting = useWaiting(sessionId, isLeader);
  const decide = useDecide(sessionId);
  const hands = useHands(sessionId);
  const setHand = useSetHand(sessionId);
  const lowerHand = useLowerHand(sessionId);
  const confirm = useConfirm();
  const act = useParticipantAction(sessionId);

  const myHandUp = hands.data?.some((hand) => hand.profileId === localParticipant.identity);
  const error = decide.error ?? setHand.error ?? act.error ?? lowerHand.error;

  function toggleHand() {
    setHand.mutate(!myHandUp, {
      onSuccess: () => broadcast({ type: "room.refresh", what: "hands" }),
    });
  }

  function lower(profileId: string) {
    lowerHand.mutate(profileId, {
      onSuccess: () => broadcast({ type: "room.refresh", what: "hands" }),
    });
  }

  async function remove(profileId: string, name: string) {
    const ok = await confirm({
      title: `Remove ${name} from this session?`,
      body: "They cannot rejoin it.",
      confirmLabel: "Remove",
      danger: true,
    });
    if (ok) act.mutate({ profileId, action: "remove" });
  }

  return (
    <Card className="flex flex-col gap-4">
      {isLeader && (waiting.data?.length ?? 0) > 0 && (
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <CardEyebrow>Waiting to join ({waiting.data?.length})</CardEyebrow>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => decide.mutate({ profileId: "all", admit: true })}
            >
              Admit all
            </Button>
          </div>
          <ul className="flex flex-col gap-1">
            {waiting.data?.map((person) => (
              <li key={person.profileId} className="flex items-center justify-between gap-2">
                <span className="text-small">{person.displayName}</span>
                <span className="flex gap-1">
                  <Button
                    size="sm"
                    onClick={() => decide.mutate({ profileId: person.profileId, admit: true })}
                  >
                    Admit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => decide.mutate({ profileId: person.profileId, admit: false })}
                  >
                    Deny
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <CardEyebrow>Raised hands</CardEyebrow>
          <Button size="sm" variant="secondary" onClick={toggleHand} disabled={setHand.isPending}>
            {myHandUp ? "Lower my hand" : "Raise my hand"}
          </Button>
        </div>
        {hands.data?.length === 0 && <p className="text-small text-text-2">No hands up.</p>}
        <ol className="flex flex-col gap-1">
          {hands.data?.map((hand, index) => (
            <li key={hand.profileId} className="flex items-center justify-between text-small">
              <span>
                {index + 1}. {hand.displayName}
              </span>
              {isLeader && (
                <Button size="sm" variant="ghost" onClick={() => lower(hand.profileId)}>
                  Lower
                </Button>
              )}
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-col gap-2">
        <CardEyebrow>In the room ({participants.length})</CardEyebrow>
        <ul className="flex flex-col gap-1">
          {participants.map((person) => {
            const name = person.name || "Guest";
            const isMe = person.identity === localParticipant.identity;
            return (
              <li key={person.identity} className="flex items-center justify-between text-small">
                <span>
                  {name}
                  {isMe && " (you)"}
                  {person.isMicrophoneEnabled ? "" : " · muted"}
                </span>
                {isLeader && !isMe && (
                  <span className="flex gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => act.mutate({ profileId: person.identity, action: "mute" })}
                    >
                      Mute
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => remove(person.identity, name)}
                    >
                      Remove
                    </Button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      {error && <ErrorText>{error.message}</ErrorText>}
    </Card>
  );
}
