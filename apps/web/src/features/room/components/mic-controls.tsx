"use client";

import { MIC_POLICIES, type MicPolicy, type Session } from "@emmaus/shared";
import { useLocalParticipantPermissions } from "@livekit/components-react";
import { MicOff } from "lucide-react";
import { useState } from "react";
import { Button, CardEyebrow } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { MIC_LABELS } from "@/features/sessions/mic-labels";
import { cn } from "@/lib/cn";
import { canShareScreen, canUseMic } from "../mic-access";
import { useMuteAll, useSetMicPolicy } from "../room-api";
import { useRoomMessages } from "../use-room-messages";

/**
 * A leader's microphone controls, like a meeting host's: mute everyone at once, and
 * choose who may talk. The choice applies to people here now and people who join later.
 */
export function MicControls({ session }: { session: Session }) {
  const muteAll = useMuteAll(session.id);
  const setPolicy = useSetMicPolicy(session.id);
  const { broadcast } = useRoomMessages();
  const [note, setNote] = useState<string>();
  const [attempted, setAttempted] = useState<MicPolicy>();
  const error = muteAll.error ?? setPolicy.error;
  const current = session.micPolicy ?? "open";

  function choose(policy: MicPolicy) {
    if (policy === current) return;
    setAttempted(policy);
    setNote(undefined);
    setPolicy.mutate(policy, {
      onSuccess: () => {
        void broadcast({ type: "room.refresh", what: "session" });
        setNote(`Now: ${MIC_LABELS[policy].label.toLowerCase()}.`);
      },
    });
  }

  function muteEveryone() {
    setNote(undefined);
    muteAll.mutate(undefined, {
      onSuccess: ({ muted }) =>
        setNote(
          muted === 0
            ? "Nobody else had their microphone on."
            : `Muted ${muted} ${muted === 1 ? "person" : "people"}.`,
        ),
    });
  }

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <CardEyebrow>Microphones</CardEyebrow>
        <Button size="sm" variant="secondary" onClick={muteEveryone} disabled={muteAll.isPending}>
          <MicOff size={14} aria-hidden /> Mute everyone
        </Button>
      </div>
      <div role="radiogroup" aria-label="Who can talk" className="grid gap-1">
        {MIC_POLICIES.filter((policy) => policy !== "muted_on_join" || current === policy).map(
          (policy) => {
            const selected = policy === current;
            return (
              <button
                key={policy}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={setPolicy.isPending}
                onClick={() => choose(policy)}
                className={cn(
                  "flex flex-col rounded-input border px-3 py-2 text-left",
                  selected ? "border-action bg-chip" : "border-line hover:border-text-2",
                )}
              >
                <span className="text-small font-semibold">{MIC_LABELS[policy].label}</span>
                <span className="text-small text-text-2">{MIC_LABELS[policy].help}</span>
              </button>
            );
          },
        )}
      </div>
      {note && (
        <p role="status" className="text-small text-success">
          {note}
        </p>
      )}
      {error && <ErrorText>{error.message}</ErrorText>}
      {setPolicy.isError && (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => attempted && setPolicy.mutate(attempted)}
        >
          Retry applying policy
        </Button>
      )}
    </section>
  );
}

/** What a guest sees when only hosts can talk: why their microphone is off, and how to
 * ask to speak. Hidden once a host lets them speak. */
export function MicNotice({ session }: { session: Session }) {
  const permissions = useLocalParticipantPermissions();
  if (session.micPolicy !== "hosts_only" || canUseMic(permissions)) return null;
  return (
    <p role="status" className="rounded-input bg-chip px-3 py-2 text-small">
      Only hosts can talk right now. Raise your hand, and a host can let you speak.
    </p>
  );
}

/** What a member or guest sees once a host has let them share their screen. Screen
 * sharing works from a computer; phone browsers cannot share a screen. */
export function ScreenNotice({ kind }: { kind: string }) {
  const permissions = useLocalParticipantPermissions();
  if (kind !== "study" || !canShareScreen(permissions)) return null;
  return (
    <p role="status" className="rounded-input bg-chip px-3 py-2 text-small">
      A host has let you share your screen. Use the share button at the bottom of the room, from a
      computer.
    </p>
  );
}
