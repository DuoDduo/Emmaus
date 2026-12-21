"use client";

import Link from "next/link";
import { buttonStyles, EmptyState } from "@/components/ui";
import { ErrorText, LoadingRows } from "@/components/ui/spinner-text";
import { useChurch } from "@/features/church/church-context";
import { useSessions } from "../api";
import { SessionCard } from "./session-card";

/** The schedule. Pass `limit` to show only the next few (as on the church home page). */
export function SessionList({ limit }: { limit?: number }) {
  const { data: sessions, isPending, isError, error } = useSessions();
  const { href, can } = useChurch();
  const isLeader = can("leader");

  const planButton = isLeader && (
    <Link href={href("admin/sessions/new")} className={buttonStyles("primary")}>
      Plan a session
    </Link>
  );

  if (isPending) return <LoadingRows rows={limit ?? 3} label="Loading the schedule…" />;
  if (isError) return <ErrorText>{error.message}</ErrorText>;
  if (sessions.length === 0) {
    return (
      <EmptyState
        title="Nothing scheduled yet"
        description={
          isLeader
            ? "Plan the first study, prayer meeting or service."
            : "When a leader plans a study or service, it will appear here."
        }
        action={planButton}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {!limit && planButton && <div className="self-start">{planButton}</div>}
      <ul className="grid gap-3 xl:grid-cols-2">
        {sessions.slice(0, limit).map((session) => (
          <li key={session.id}>
            <SessionCard session={session} />
          </li>
        ))}
      </ul>
    </div>
  );
}
