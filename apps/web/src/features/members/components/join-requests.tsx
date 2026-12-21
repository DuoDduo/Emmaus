"use client";

import { Button, Card } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { formatDate } from "@/lib/format";
import { useDecideRequest, useMembers } from "../api";

/** People who asked to join. Leaders and above approve or decline each request. */
export function JoinRequests() {
  const { data: requests, isPending, isError, error } = useMembers("pending");
  const decide = useDecideRequest();

  if (isPending) return <LoadingText />;
  if (isError) return <ErrorText>{error.message}</ErrorText>;
  if (requests.length === 0) {
    return <p className="text-body text-text-2">No one is waiting to join.</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      {decide.isError && <ErrorText>{decide.error.message}</ErrorText>}
      {requests.map((person) => (
        <Card key={person.id} className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col">
            <p className="text-body font-semibold">{person.displayName}</p>
            <p className="text-small text-text-2">
              {person.email ? `${person.email} · ` : ""}Asked {formatDate(person.joinedAt)}
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={decide.isPending}
              onClick={() => decide.mutate({ memberId: person.id, approve: true })}
            >
              Approve
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={decide.isPending}
              onClick={() => decide.mutate({ memberId: person.id, approve: false })}
            >
              Decline
            </Button>
          </div>
        </Card>
      ))}
    </div>
  );
}
