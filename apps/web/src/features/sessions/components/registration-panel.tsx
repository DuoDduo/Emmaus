"use client";

import { Button, Card, CardEyebrow } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { useRegistrants, useRegistration, useSetRegistration } from "../api";

/** "I'm coming" on a session card, with the places left when there is a limit. */
export function RegisterButton({ sessionId }: { sessionId: string }) {
  const status = useRegistration(sessionId);
  const change = useSetRegistration(sessionId);
  if (!status.data) return null;
  const { registered, full, capacity, registeredCount } = status.data;
  const left = capacity === null ? null : Math.max(capacity - registeredCount, 0);

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        size="sm"
        variant={registered ? "secondary" : "ghost"}
        aria-pressed={registered}
        disabled={change.isPending || (full && !registered)}
        onClick={() => change.mutate(!registered)}
      >
        {registered ? "You're coming" : full ? "Full" : "I'm coming"}
      </Button>
      {left !== null && !registered && (
        <span className="text-small text-text-2">{left} places left</span>
      )}
      {change.isError && <ErrorText>{change.error.message}</ErrorText>}
    </div>
  );
}

/** Leaders: who said they are coming. */
export function Registrants({ sessionId }: { sessionId: string }) {
  const people = useRegistrants(sessionId);
  const status = useRegistration(sessionId);
  const capacity = status.data?.capacity;
  const count = people.data ? ` (${people.data.length}${capacity ? ` of ${capacity}` : ""})` : "";

  return (
    <Card className="flex flex-col gap-3">
      <CardEyebrow>Coming{count}</CardEyebrow>
      {people.isPending && <LoadingText />}
      {people.isError && <ErrorText>{people.error.message}</ErrorText>}
      {people.data?.length === 0 && (
        <p className="text-small text-text-2">Nobody has said they are coming yet.</p>
      )}
      <ul className="flex flex-wrap gap-2">
        {people.data?.map((person) => (
          <li key={person.profileId} className="rounded-input border border-line px-3 py-1">
            <span className="text-small">{person.displayName}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
