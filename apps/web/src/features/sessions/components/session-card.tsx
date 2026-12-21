"use client";

import type { Session } from "@emmaus/shared";
import Link from "next/link";
import { Badge, buttonStyles, Card, CardEyebrow, CardTitle } from "@/components/ui";
import { useChurch } from "@/features/church/church-context";
import { formatSessionTime } from "@/lib/format";
import { KIND_LABELS } from "../kind-labels";
import { RegisterButton } from "./registration-panel";
import { ReminderButton } from "./reminder-button";

/** Members can enter a room from 15 minutes before it starts. */
const OPENS_EARLY_MS = 15 * 60 * 1000;

function canJoinNow(session: Session): boolean {
  if (session.status === "live") return true;
  return new Date(session.startsAt).getTime() - Date.now() <= OPENS_EARLY_MS;
}

/** One session in the schedule: when, what, and either Join or Remind me. */
export function SessionCard({ session }: { session: Session }) {
  const { href, can } = useChurch();
  const isLeader = can("leader");
  const joinable = isLeader || canJoinNow(session);

  return (
    <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <CardEyebrow>{KIND_LABELS[session.kind]}</CardEyebrow>
          {session.status === "live" && <Badge tone="live">Live</Badge>}
        </div>
        <CardTitle className="font-display">{session.title}</CardTitle>
        <p className="text-small text-text-2">
          {formatSessionTime(session.startsAt)}
          {session.passage && ` · ${session.passage}`}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {session.status === "scheduled" && <RegisterButton sessionId={session.id} />}
        {isLeader && (
          <Link
            href={href(`admin/sessions/${session.id}`)}
            className={buttonStyles("secondary", "sm")}
          >
            Manage
          </Link>
        )}
        {joinable ? (
          <Link href={href(`sessions/${session.id}`)} className={buttonStyles("primary")}>
            Join
          </Link>
        ) : (
          <ReminderButton sessionId={session.id} />
        )}
      </div>
    </Card>
  );
}
