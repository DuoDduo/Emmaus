"use client";

import { useConfirm } from "@/components/ui/dialog-provider";
import { useLocalParticipant, useParticipants } from "@livekit/components-react";
import { useState } from "react";
import { Button, Card, CardEyebrow } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { useSession } from "@/features/sessions/api";
import { cn } from "@/lib/cn";
import { canShareScreen, canUseMic, isHost } from "../mic-access";
import {
  useAllowScreen,
  useAllowSpeaking,
  useDecide,
  useHands,
  useLowerHand,
  useParticipantAction,
  useSetHand,
  useWaiting,
} from "../room-api";
import { useIsLeader } from "../use-is-leader";
import { useRoomMessages } from "../use-room-messages";
import { initials } from "./conference";
import { MicControls, MicNotice, ScreenNotice } from "./mic-controls";

/**
 * Who is here: microphone controls (leaders), the waiting room (leaders), the
 * raised-hand queue, and everyone in the room, with mute, "let speak", "let share
 * screen" and remove for leaders. Identities are profile ids, or "guest_<id>" for guests (who show as "Name
 * (guest)").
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
  const speak = useAllowSpeaking(sessionId);
  const screen = useAllowScreen(sessionId);
  const session = useSession(sessionId).data;
  const [notice, setNotice] = useState<string>();
  const hostsOnly = session?.micPolicy === "hosts_only";
  // Screen sharing is for video Bible studies; in a livestream only leaders publish.
  const screens = session?.kind === "study";

  const myHandUp = hands.data?.some((hand) => hand.profileId === localParticipant.identity);
  const error =
    decide.error ?? setHand.error ?? act.error ?? lowerHand.error ?? speak.error ?? screen.error;

  /** Whether this person in the room may use their mic now (for "Let speak" / "Stop"). */
  function micAllowed(identity: string): boolean {
    const person = participants.find((p) => p.identity === identity);
    return canUseMic(person?.permissions);
  }

  function screenAllowed(identity: string): boolean {
    const person = participants.find((p) => p.identity === identity);
    return canShareScreen(person?.permissions);
  }

  function guest(identity: string): boolean {
    const person = participants.find((p) => p.identity === identity);
    return Boolean(session && person && !isHost(session, identity, person.metadata));
  }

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
      body: "They leave the room now. If they ask to join again, they wait until a leader lets them back in.",
      confirmLabel: "Remove",
      danger: true,
    });
    if (ok) act.mutate({ profileId, action: "remove" });
  }

  return (
    <Card className="flex flex-col gap-4">
      {session && (isLeader ? <MicControls session={session} /> : <MicNotice session={session} />)}
      {session && !isLeader && <ScreenNotice kind={session.kind} />}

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
                <span className="flex gap-1">
                  {hostsOnly && guest(hand.profileId) && !micAllowed(hand.profileId) && (
                    <Button
                      size="sm"
                      onClick={() =>
                        speak.mutate(
                          { profileId: hand.profileId, allowed: true },
                          { onSuccess: () => lower(hand.profileId) },
                        )
                      }
                    >
                      Let speak
                    </Button>
                  )}
                  {screens && guest(hand.profileId) && !screenAllowed(hand.profileId) && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        screen.mutate(
                          { profileId: hand.profileId, allowed: true },
                          { onSuccess: () => lower(hand.profileId) },
                        )
                      }
                    >
                      Let share screen
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => lower(hand.profileId)}>
                    Lower
                  </Button>
                </span>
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
              <li
                key={person.identity}
                className="flex flex-wrap items-center justify-between gap-2 py-1 text-small"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-full",
                      "bg-chip text-label font-semibold text-text",
                    )}
                  >
                    {initials(name)}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-semibold text-text">
                      {name}
                      {isMe && <span className="font-normal text-text-2"> (you)</span>}
                    </span>
                    <span className="text-text-2">
                      {!person.permissions
                        ? "Microphone status unavailable"
                        : !canUseMic(person.permissions)
                          ? "Speaking access blocked"
                          : person.isSpeaking
                            ? "Speaking"
                            : person.isMicrophoneEnabled
                              ? "Mic on"
                              : "Mic off"}
                    </span>
                  </span>
                </span>
                {isLeader && !isMe && (
                  <span className="flex flex-wrap gap-1">
                    {session?.kind !== "livestream" && guest(person.identity) && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          speak.mutate(
                            {
                              profileId: person.identity,
                              allowed: !canUseMic(person.permissions),
                            },
                            {
                              onSuccess: () =>
                                setNotice(
                                  "Microphone access updated. The participant chooses when to turn it on.",
                                ),
                            },
                          )
                        }
                      >
                        {canUseMic(person.permissions) ? "Revoke mic access" : "Allow mic access"}
                      </Button>
                    )}
                    {screens && guest(person.identity) && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          screen.mutate({
                            profileId: person.identity,
                            allowed: !canShareScreen(person.permissions),
                          })
                        }
                      >
                        {canShareScreen(person.permissions)
                          ? "Stop screen share"
                          : "Let share screen"}
                      </Button>
                    )}
                    {person.isMicrophoneEnabled && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          act.mutate(
                            { profileId: person.identity, action: "mute" },
                            { onSuccess: () => setNotice("Mute requested.") },
                          )
                        }
                      >
                        Mute
                      </Button>
                    )}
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
      {notice && (
        <p role="status" className="text-small text-text-2">
          {notice}
        </p>
      )}
    </Card>
  );
}
