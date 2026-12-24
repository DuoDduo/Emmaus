import { AUDIT_TOPICS, auditActor, auditDetail, auditPhrase } from "@emmaus/shared";
import { useState } from "react";
import { Select } from "@/components/form";
import { Body, Button, Card, ErrorState, LoadingState } from "@/components/ui";
import { useAuditLog } from "@/features/manage/api";
import { Line, ManagePage } from "@/features/manage/parts";
import { formatWhen } from "@/features/sessions/api";
import { errorMessage } from "@/lib/api-client";

/** Who did what in this church, and when. */
export default function AuditLog() {
  return (
    <ManagePage title="Audit log" intro="Who changed what, newest first." minimum="admin">
      {() => <Log />}
    </ManagePage>
  );
}

function Log() {
  const [topic, setTopic] = useState("");
  const log = useAuditLog(topic);
  const entries = log.data?.pages.flat() ?? [];

  return (
    <>
      <Select label="Show" value={topic} onChange={setTopic} options={AUDIT_TOPICS} />
      {log.isPending ? <LoadingState /> : null}
      {log.isError ? (
        <ErrorState message={errorMessage(log.error)} onRetry={() => void log.refetch()} />
      ) : null}
      {log.isSuccess && !entries.length ? (
        <Body muted>{topic ? "Nothing here yet." : "Nothing recorded yet."}</Body>
      ) : null}
      {entries.length ? (
        <Card style={{ gap: 0, paddingVertical: 4 }}>
          {entries.map((entry, i) => (
            <Line
              key={entry.id}
              title={`${auditActor(entry)} ${auditPhrase(entry.action)}`}
              detail={[auditDetail(entry), formatWhen(entry.createdAt)]
                .filter(Boolean)
                .join(" · ")}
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
