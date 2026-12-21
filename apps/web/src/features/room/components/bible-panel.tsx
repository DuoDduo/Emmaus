"use client";

import { useState, type FormEvent } from "react";
import { Button, Card, CardEyebrow, Input } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { useBiblePassage } from "../bible-api";
import { TranslationSelect } from "./translation-select";
import { useIsLeader } from "../use-is-leader";
import { useRoomMessages } from "../use-room-messages";

/**
 * The shared Bible. When the leader moves to a passage, everyone's panel follows
 * (the reference travels over the room's data channel) and each person's panel
 * loads the text from the API, which caches it, so the room stays in step.
 */
export function BiblePanel({ initialReference }: { initialReference: string | null }) {
  const isLeader = useIsLeader();
  const [reference, setReference] = useState(initialReference ?? "");
  const [draft, setDraft] = useState("");
  const passage = useBiblePassage(reference);

  const { broadcast } = useRoomMessages((message) => {
    if (message.type === "bible.goto") setReference(message.reference);
  });

  function showEveryone(event: FormEvent) {
    event.preventDefault();
    const next = draft.trim();
    if (!next) return;
    setReference(next);
    broadcast({ type: "bible.goto", reference: next });
    setDraft("");
  }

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
          <p className="max-h-80 overflow-y-auto whitespace-pre-line text-body leading-relaxed">
            {passage.data.text}
          </p>
          {passage.data.copyright && (
            <p className="text-small text-text-2">{passage.data.copyright}</p>
          )}
        </div>
      )}

      {isLeader && (
        <form onSubmit={showEveryone} className="flex flex-col gap-2">
          <Input
            label="Go to passage"
            placeholder="Luke 24:13-35"
            maxLength={60}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <Button type="submit" variant="secondary" size="sm">
            Show everyone
          </Button>
        </form>
      )}
    </Card>
  );
}
