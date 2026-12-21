"use client";

import { Badge, Button, Card } from "@/components/ui";
import { useUndoableRemove } from "@/components/ui/undo";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { ROLE_LABELS } from "@/features/auth/role-labels";
import { formatDate } from "@/lib/format";
import { useInvitations, useRevokeInvitation } from "../api";

/** Invitations not yet accepted. Expired ones can be revoked and sent again. */
export function InvitationList() {
  const { data: invitations, isPending, isError, error } = useInvitations();
  const revoke = useRevokeInvitation();
  const undo = useUndoableRemove();

  if (isPending) return <LoadingText />;
  if (isError) return <ErrorText>{error.message}</ErrorText>;
  const open = invitations.filter((item) => !undo.hidden.has(item.id));
  if (open.length === 0) {
    return <p className="text-body text-text-2">No open invitations.</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      {revoke.isError && <ErrorText>{revoke.error.message}</ErrorText>}
      {open.map((invitation) => (
        <Card key={invitation.id} className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col">
            <p className="truncate text-body font-semibold">{invitation.email}</p>
            <p className="text-small text-text-2">
              {ROLE_LABELS[invitation.role]} · expires {formatDate(invitation.expiresAt)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {invitation.state === "expired" && <Badge tone="warning">Expired</Badge>}
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                undo.remove(
                  invitation.id,
                  `Invitation to ${invitation.email} revoked`,
                  (restore) => revoke.mutate(invitation.id, { onError: restore }),
                )
              }
            >
              Revoke
            </Button>
          </div>
        </Card>
      ))}
    </div>
  );
}
