"use client";

import { Badge, Card, ConfirmButton } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { ROLE_LABELS } from "@/features/auth/role-labels";
import { formatDate } from "@/lib/format";
import { useInvitations, useRevokeInvitation } from "../api";

/** Invitations not yet accepted. Expired ones can be revoked and sent again. */
export function InvitationList() {
  const { data: invitations, isPending, isError, error } = useInvitations();
  const revoke = useRevokeInvitation();

  if (isPending) return <LoadingText />;
  if (isError) return <ErrorText>{error.message}</ErrorText>;
  if (invitations.length === 0) {
    return <p className="text-body text-text-2">No open invitations.</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      {revoke.isError && <ErrorText>{revoke.error.message}</ErrorText>}
      {invitations.map((invitation) => (
        <Card key={invitation.id} className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col">
            <p className="truncate text-body font-semibold">{invitation.email}</p>
            <p className="text-small text-text-2">
              {ROLE_LABELS[invitation.role]} · expires {formatDate(invitation.expiresAt)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {invitation.state === "expired" && <Badge tone="warning">Expired</Badge>}
            <ConfirmButton
              question={`Revoke the invitation to ${invitation.email}?`}
              confirmLabel="Revoke"
              disabled={revoke.isPending}
              onConfirm={() => revoke.mutate(invitation.id)}
            >
              Revoke
            </ConfirmButton>
          </div>
        </Card>
      ))}
    </div>
  );
}
