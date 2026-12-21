"use client";

import type { AuditEntry } from "@emmaus/shared";
import { useState } from "react";
import { Button, Card, EmptyState, Input, LoadingRows } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { formatSessionTime } from "@/lib/format";
import { useDebounced } from "@/lib/use-debounced";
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

/** Who did what in this church, and when: newest first, filterable, older on request. */
export function AuditLog() {
  const { slug } = useChurch();
  const [filter, setFilter] = useState("");
  const action = useDebounced(filter);
  const log = useAuditLog(slug, action);
  const entries = log.data?.pages.flat() ?? [];

  return (
    <div className="flex flex-col gap-4">
      <Input
        label="Filter by action"
        hint="For example member, invitation or session."
        value={filter}
        onChange={(event) => setFilter(event.target.value)}
        className="max-w-sm"
        type="search"
      />
      {log.isPending && <LoadingRows rows={4} label="Loading the audit log" />}
      {log.isError && <ErrorText>{log.error.message}</ErrorText>}
      {log.isSuccess && entries.length === 0 && (
        <EmptyState title={action ? "Nothing matches that filter" : "Nothing recorded yet"} />
      )}
      {entries.length > 0 && (
        <Card className="p-0">
          <ol className="divide-y divide-line">
            {entries.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-col gap-0.5 p-4 sm:flex-row sm:justify-between"
              >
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
      )}
      {log.hasNextPage && (
        <Button
          variant="secondary"
          className="self-start"
          disabled={log.isFetchingNextPage}
          onClick={() => log.fetchNextPage()}
        >
          {log.isFetchingNextPage ? "Loading…" : "Load older"}
        </Button>
      )}
    </div>
  );
}
