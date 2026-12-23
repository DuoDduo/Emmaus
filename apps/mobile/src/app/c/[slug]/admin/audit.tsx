import type { AuditEntry } from "@emmaus/shared";
import { useEffect, useState } from "react";
import { Body, Button, Card, ErrorState, LoadingState, TextField } from "@/components/ui";
import { useAuditLog } from "@/features/manage/api";
import { Line, ManagePage } from "@/features/manage/parts";
import { formatWhen } from "@/features/sessions/api";
import { errorMessage } from "@/lib/api-client";

/** Same words as the website. */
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

function detail({ metadata, createdAt }: AuditEntry): string {
  const { from, to, role, fields } = metadata;
  const what =
    from && to
      ? `${String(from)} → ${String(to)}`
      : role
        ? `as ${String(role)}`
        : Array.isArray(fields)
          ? fields.join(", ")
          : "";
  return [what, formatWhen(createdAt)].filter(Boolean).join(" · ");
}

/** Who did what in this church, and when. */
export default function AuditLog() {
  return (
    <ManagePage title="Audit log" intro="Who changed what, newest first." minimum="admin">
      {() => <Log />}
    </ManagePage>
  );
}

function Log() {
  const [text, setText] = useState("");
  const [action, setAction] = useState("");
  const log = useAuditLog(action);
  const entries = log.data?.pages.flat() ?? [];

  // Search a moment after typing stops, not on every letter.
  useEffect(() => {
    const timer = setTimeout(() => setAction(text.trim()), 400);
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <>
      <TextField
        label="Filter by action"
        hint="For example member, invitation or session."
        input={{
          value: text,
          onChangeText: setText,
          autoCapitalize: "none",
          autoCorrect: false,
        }}
      />
      {log.isPending ? <LoadingState /> : null}
      {log.isError ? (
        <ErrorState message={errorMessage(log.error)} onRetry={() => void log.refetch()} />
      ) : null}
      {log.isSuccess && !entries.length ? (
        <Body muted>{action ? "Nothing matches that filter." : "Nothing recorded yet."}</Body>
      ) : null}
      {entries.length ? (
        <Card style={{ gap: 0, paddingVertical: 4 }}>
          {entries.map((entry, i) => (
            <Line
              key={entry.id}
              title={`${entry.actorName ?? "Someone"} ${ACTIONS[entry.action] ?? entry.action}`}
              detail={detail(entry)}
              last={i === entries.length - 1}
            />
          ))}
        </Card>
      ) : null}
      {log.hasNextPage ? (
        <Button
          label="Load older"
          variant="secondary"
          busy={log.isFetchingNextPage}
          onPress={() => void log.fetchNextPage()}
        />
      ) : null}
    </>
  );
}
