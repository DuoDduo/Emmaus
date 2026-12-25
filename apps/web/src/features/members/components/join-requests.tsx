"use client";

import type { Member } from "@emmaus/shared";
import { useState } from "react";
import { Button, Card, useConfirm } from "@/components/ui";
import { Initials } from "@/components/ui/initials";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { formatDate } from "@/lib/format";
import { useDecideRequest, useMembers } from "../api";

/** People who asked to join. Leaders and above approve or decline each request. */
export function JoinRequests() {
  const { data: requests, isPending, isError, error } = useMembers("pending");
  const decide = useDecideRequest();
  const confirm = useConfirm();
  const [done, setDone] = useState<string>();

  async function answer(person: Member, approve: boolean) {
    const sure =
      approve ||
      (await confirm({
        title: `Decline ${person.displayName}?`,
        body: "They can ask to join again.",
        confirmLabel: "Decline",
        danger: true,
      }));
    if (!sure) return;
    setDone(undefined);
    decide.mutate(
      { memberId: person.id, approve },
      {
        onSuccess: () =>
          setDone(
            approve
              ? `${person.displayName} is now a member.`
              : `You declined ${person.displayName}.`,
          ),
      },
    );
  }

  if (isPending) return <LoadingText />;
  if (isError) return <ErrorText>{error.message}</ErrorText>;
  return (
    <div className="flex flex-col gap-2">
      <p role="status" className="text-small font-semibold text-success empty:hidden">
        {done}
      </p>
      {requests.length === 0 && (
        <p className="text-body text-text-2">No one is waiting to join.</p>
      )}
      {decide.isError && <ErrorText>{decide.error.message}</ErrorText>}
      {requests.map((person) => (
        <Card key={person.id} className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-4">
            <Initials name={person.displayName} />
            <div className="min-w-0">
              <p className="text-body font-semibold">{person.displayName}</p>
              <p className="text-small text-text-2">
                {person.email ? `${person.email} · ` : ""}Asked {formatDate(person.joinedAt)}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={decide.isPending}
              onClick={() => void answer(person, true)}
            >
              Approve
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={decide.isPending}
              onClick={() => void answer(person, false)}
            >
              Decline
            </Button>
          </div>
        </Card>
      ))}
    </div>
  );
}
