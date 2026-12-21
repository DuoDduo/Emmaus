"use client";

import { useRemoteParticipants } from "@livekit/components-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, Card, CardEyebrow, Input } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { useBiblePassage } from "../bible-api";
import { useIsLeader } from "../use-is-leader";
import { useRoomMessages } from "../use-room-messages";
import { ShownToEveryone } from "./shown-to-everyone";
import { TranslationSelect } from "./translation-select";

/**
 * The shared Bible. When the leader moves to a passage, everyone's panel follows
 * (the reference travels over the room's data channel) and each person's panel
 * loads the text from the API, which caches it, so the room stays in step.
 *
 * Each member's panel answers "seen" once the passage arrives, so the leader can see
 * how many people have it on screen. Someone who joins late is sent it again.
 */
export function BiblePanel({ initialReference }: { initialReference: string | null }) {
  const isLeader = useIsLeader();
  const [reference, setReference] = useState(initialReference ?? "");
  const [draft, setDraft] = useState("");
  const passage = useBiblePassage(reference);
  const others = useRemoteParticipants();
  // What the leader last showed everyone, and who has said it is on their screen.
  const [shown, setShown] = useState<string | null>(null);
  const [seenBy, setSeenBy] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string>();
  const shownRef = useRef<string | null>(null);

  const { broadcast } = useRoomMessages((message, from) => {
    if (message.type === "bible.goto") {
      setReference(message.reference);
      // Everyone answers, other leaders too, so the count can reach "everyone".
      void broadcast({ type: "bible.seen", reference: message.reference });
    }
    if (message.type === "bible.seen" && isLeader && from) {
      if (message.reference !== shownRef.current) return;
      setSeenBy((all) => (all.has(from) ? all : new Set(all).add(from)));
    }
  });

  // Someone joined after the leader showed a passage: send it again so they get it too.
  const otherCount = others.length;
  const lastCount = useRef(otherCount);
  useEffect(() => {
    const joined = otherCount > lastCount.current;
    lastCount.current = otherCount;
    if (isLeader && joined && shownRef.current) {
      void broadcast({ type: "bible.goto", reference: shownRef.current });
    }
  }, [otherCount, isLeader, broadcast]);

  async function showEveryone(event: FormEvent) {
    event.preventDefault();
    const next = draft.trim();
    if (!next) return;
    setReference(next);
    setSending(true);
    setSendError(undefined);
    try {
      await broadcast({ type: "bible.goto", reference: next });
      shownRef.current = next;
      setShown(next);
      setSeenBy(new Set());
      setDraft("");
    } catch {
      setSendError("The passage did not reach the room. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  const present = new Set(others.map((participant) => participant.identity));
  const seenCount = [...seenBy].filter((identity) => present.has(identity)).length;

  return (
    <Card className="flex flex-col gap-3">
      <CardEyebrow>Shared Bible</CardEyebrow>
      <TranslationSelect />
      <p className="font-display text-h2" aria-live="polite">
        {passage.data?.reference || reference || "No passage yet"}
      </p>

      {passage.isLoading && <LoadingText />}
      {passage.isError && <ErrorText>{passage.error.message}</ErrorText>}
      {passage.data && (
        <div className="flex flex-col gap-2">
          <p className="whitespace-pre-line font-display text-scripture text-text">
            {passage.data.text}
          </p>
          {passage.data.copyright && (
            <p className="text-small text-text-2">{passage.data.copyright}</p>
          )}
        </div>
      )}

      {isLeader && (
        <form onSubmit={showEveryone} className="flex flex-col gap-2">
          {shown && <ShownToEveryone reference={shown} seen={seenCount} total={present.size} />}
          <Input
            label="Go to passage"
            placeholder="Luke 24:13-35"
            maxLength={60}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <Button type="submit" variant="secondary" size="sm" disabled={sending}>
            {sending ? "Sending…" : "Show everyone"}
          </Button>
          {sendError && <ErrorText>{sendError}</ErrorText>}
        </form>
      )}
    </Card>
  );
}
