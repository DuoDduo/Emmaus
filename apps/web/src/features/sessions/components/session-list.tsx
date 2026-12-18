"use client";

import Link from "next/link";
import { buttonStyles, EmptyState } from "@/components/ui";
import { useRole } from "@/features/auth/api";
import { useSessions } from "../api";
import { SessionCard } from "./session-card";

/** The schedule. Pass `limit` to show only the next few (as on the home page). */
export function SessionList({ limit }: { limit?: number }) {
  const { data: sessions, isPending, isError, error } = useSessions();
  const { isLeader } = useRole();

  const planButton = isLeader && (
    <Link href="/schedule/new" className={buttonStyles("primary")}>
      Plan a session
    </Link>
  );

  if (isPending) return <p className="text-body text-text-2">Loading the schedule…</p>;
  if (isError) {
    return (
      <p role="alert" className="text-body text-error">
        {error.message}
      </p>
    );
  }
  if (sessions.length === 0) {
    return (
      <EmptyState
        title="Nothing scheduled yet"
        description={
          isLeader
            ? "Plan the first study, prayer room or service."
            : "When a leader plans a study or service, it will appear here."
        }
        action={planButton}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {!limit && planButton && <div className="self-start">{planButton}</div>}
      <ul className="flex flex-col gap-3">
        {sessions.slice(0, limit).map((session) => (
          <li key={session.id}>
            <SessionCard session={session} isLeader={isLeader} />
          </li>
        ))}
      </ul>
    </div>
  );
}
