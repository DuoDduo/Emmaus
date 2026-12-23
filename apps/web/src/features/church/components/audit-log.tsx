"use client";

import { AUDIT_TOPICS, auditActor, auditDetail, auditPhrase } from "@emmaus/shared";
import { useState } from "react";
import { Button, Card, EmptyState, LoadingRows, Select } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { formatSessionTime } from "@/lib/format";
import { useAuditLog } from "../api";
import { useChurch } from "../church-context";

/** Who did what in this church, and when: newest first, filterable, older on request. */
export function AuditLog() {
  const { slug } = useChurch();
  const [topic, setTopic] = useState("");
  const log = useAuditLog(slug, topic);
  const entries = log.data?.pages.flat() ?? [];

  return (
    <div className="flex flex-col gap-4">
      <Select
        label="Show"
        value={topic}
        onChange={(event) => setTopic(event.target.value)}
        className="max-w-sm"
      >
        {AUDIT_TOPICS.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </Select>
      {log.isPending && <LoadingRows rows={4} label="Loading the audit log" />}
      {log.isError && <ErrorText>{log.error.message}</ErrorText>}
      {log.isSuccess && entries.length === 0 && (
        <EmptyState title={topic ? "Nothing here yet" : "Nothing recorded yet"} />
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
                  <strong>{auditActor(entry)}</strong> {auditPhrase(entry.action)}
                  {auditDetail(entry) && (
                    <span className="text-text-2"> · {auditDetail(entry)}</span>
                  )}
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
