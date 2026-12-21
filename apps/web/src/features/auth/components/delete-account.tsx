"use client";

import { useConfirm } from "@/components/ui/dialog-provider";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Card, CardEyebrow, Textarea } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { api, post } from "@/lib/api-client";
import { formatSessionTime } from "@/lib/format";

interface DeletionStatus {
  requestedAt: string | null;
  reason: string | null;
}

const KEY = ["deletion-request"] as const;

/** Ask Emmaus to delete your account, or take the request back. */
export function DeleteAccount() {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const status = useQuery({
    queryKey: KEY,
    queryFn: () => api<DeletionStatus>("/me/deletion-request"),
  });
  const confirm = useConfirm();
  const change = useMutation({
    mutationFn: (ask: boolean) =>
      ask
        ? post<DeletionStatus>("/me/deletion-request", { reason: reason.trim() || undefined })
        : api<DeletionStatus>("/me/deletion-request", { method: "DELETE" }),
    onSuccess: (next) => queryClient.setQueryData(KEY, next),
  });
  const requestedAt = status.data?.requestedAt;

  return (
    <Card className="flex flex-col gap-3">
      <CardEyebrow>Delete your account</CardEyebrow>
      {requestedAt ? (
        <>
          <p className="text-body">
            You asked on {formatSessionTime(requestedAt)}. Emmaus staff will delete your account
            and everything that belongs to it. Changed your mind?
          </p>
          <Button
            variant="secondary"
            className="self-start"
            disabled={change.isPending}
            onClick={() => change.mutate(false)}
          >
            Keep my account
          </Button>
        </>
      ) : (
        <>
          <p className="text-small text-text-2">
            Your profile, notes, reminders and memberships are removed for good. If you own a
            church, hand it on or close it first.
          </p>
          <Textarea
            label="Why are you leaving? (optional)"
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          <Button
            variant="danger"
            className="self-start"
            disabled={change.isPending}
            onClick={async () => {
              const ok = await confirm({
                title: "Ask Emmaus to delete your account?",
                confirmLabel: "Ask to delete",
                danger: true,
              });
              if (ok) change.mutate(true);
            }}
          >
            Ask to delete my account
          </Button>
        </>
      )}
      {status.isError && <ErrorText>{status.error.message}</ErrorText>}
      {change.isError && <ErrorText>{change.error.message}</ErrorText>}
    </Card>
  );
}
