"use client";

import { useState, type FormEvent } from "react";
import { Button, Card, CardEyebrow, Input } from "@/components/ui";
import { useIsLeader } from "../use-is-leader";
import { useRoomMessages } from "../use-room-messages";

/**
 * The shared Bible. When the leader moves to a passage, everyone's panel follows.
 * Passage text from API.Bible plugs in here next (see docs/architecture.md).
 */
export function BiblePanel({ initialReference }: { initialReference: string | null }) {
  const isLeader = useIsLeader();
  const [reference, setReference] = useState(initialReference ?? "");
  const [draft, setDraft] = useState("");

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
      <p className="font-display text-h2" aria-live="polite">
        {reference || "No passage yet"}
      </p>

      {isLeader && (
        <form onSubmit={showEveryone} className="flex flex-col gap-2">
          <Input
            label="Go to passage"
            placeholder="Luke 24:13-35"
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
