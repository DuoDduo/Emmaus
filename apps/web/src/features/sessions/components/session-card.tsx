import type { Session } from "@emmaus/shared";
import Link from "next/link";
import { Badge, buttonStyles, Card, CardEyebrow, CardTitle } from "@/components/ui";
import { formatSessionTime } from "@/lib/format";
import { KIND_LABELS } from "../kind-labels";
import { ReminderButton } from "./reminder-button";

/** Members can enter a room from 15 minutes before it starts. */
const OPENS_EARLY_MS = 15 * 60 * 1000;

function canJoinNow(session: Session): boolean {
  if (session.status === "live") return true;
  return new Date(session.startsAt).getTime() - Date.now() <= OPENS_EARLY_MS;
}

interface SessionCardProps {
  session: Session;
  /** Leaders can open the room at any time and manage the session. */
  isLeader?: boolean;
}

/** One session in the schedule: when, what, and either Join or Remind me. */
export function SessionCard({ session, isLeader = false }: SessionCardProps) {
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
        {isLeader && (
          <Link href={`/schedule/${session.id}`} className={buttonStyles("secondary", "sm")}>
            Manage
          </Link>
        )}
        {joinable ? (
          <Link href={`/sessions/${session.id}`} className={buttonStyles("primary")}>
            Join
          </Link>
        ) : (
          <ReminderButton sessionId={session.id} />
        )}
      </div>
    </Card>
  );
}
