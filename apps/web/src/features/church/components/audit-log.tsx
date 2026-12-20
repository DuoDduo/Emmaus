"use client";

import type { AuditEntry } from "@emmaus/shared";
import { Card, EmptyState } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { formatSessionTime } from "@/lib/format";
import { useAuditLog } from "../api";
import { useChurch } from "../church-context";

const ACTIONS: Record<string, string> = {
  "church.created": "registered the church",
  "church.updated": "updated the church's details",
  "member.role_changed": "changed a member's role",
  "member.removed": "removed a member",
  "member.left": "left the church",
  "member.requested": "asked to join",
  "member.approved": "approved a join request",
  "member.declined": "declined a join request",
  "invitation.created": "created an invitation",
  "invitation.revoked": "revoked an invitation",
  "invitation.accepted": "accepted an invitation",
};

function detail(entry: AuditEntry): string {
  const { from, to, role, fields } = entry.metadata as Record<string, unknown>;
  if (from && to) return `${String(from)} → ${String(to)}`;
  if (role) return `as ${String(role)}`;
  if (Array.isArray(fields) && fields.length) return fields.join(", ");
  return "";
}

/** The latest 100 actions in this church: who did what, and when. */
export function AuditLog() {
  const { slug } = useChurch();
  const { data: entries, isPending, isError, error } = useAuditLog(slug);

  if (isPending) return <LoadingText />;
  if (isError) return <ErrorText>{error.message}</ErrorText>;
  if (entries.length === 0) return <EmptyState title="Nothing recorded yet" />;

  return (
    <Card className="p-0">
      <ol className="divide-y divide-line">
        {entries.map((entry) => (
          <li key={entry.id} className="flex flex-col gap-0.5 p-4 sm:flex-row sm:justify-between">
            <p className="text-body">
              <strong>{entry.actorName ?? "Someone"}</strong>{" "}
              {ACTIONS[entry.action] ?? entry.action}
              {detail(entry) && <span className="text-text-2"> · {detail(entry)}</span>}
            </p>
            <time dateTime={entry.createdAt} className="shrink-0 text-small text-text-2">
              {formatSessionTime(entry.createdAt)}
            </time>
          </li>
        ))}
      </ol>
    </Card>
  );
}
