"use client";

import type { Session } from "@emmaus/shared";
import { useState, type FormEvent } from "react";
import { Button, Input } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { useUpdateSession } from "../api";

/** "2026-12-20T19:00" in the reader's own time, for a datetime-local field. */
function toInput(iso: string): string {
  const date = new Date(iso);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

/** Leaders move a scheduled session. Members' reminders move with it. */
export function SessionReschedule({ session }: { session: Session }) {
  const update = useUpdateSession(session.id);
  const [startsAt, setStartsAt] = useState(toInput(session.startsAt));

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!startsAt) return;
    update.mutate({ startsAt: new Date(startsAt).toISOString() });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-wrap items-end gap-3 border-t border-line pt-4"
    >
      <Input
        label="Move to"
        type="datetime-local"
        required
        value={startsAt}
        onChange={(event) => setStartsAt(event.target.value)}
      />
      <Button type="submit" variant="secondary" disabled={update.isPending}>
        {update.isPending ? "Saving…" : "Save new time"}
      </Button>
      {update.isSuccess && (
        <p role="status" className="text-small text-success">
          Moved. Reminders now follow the new time.
        </p>
      )}
      {update.isError && <ErrorText>{update.error.message}</ErrorText>}
    </form>
  );
}
