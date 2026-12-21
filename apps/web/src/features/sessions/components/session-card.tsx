"use client";

import type { Session } from "@emmaus/shared";
import Link from "next/link";
import { Badge, buttonStyles, Card, CardEyebrow, CardTitle } from "@/components/ui";
import { useChurch } from "@/features/church/church-context";
import { cn } from "@/lib/cn";
import { formatSessionTime, startedLine } from "@/lib/format";
import { KIND_LABELS } from "../kind-labels";
import { AddToCalendar } from "./add-to-calendar";
import { RegisterButton } from "./registration-panel";
import { ReminderButton } from "./reminder-button";
import { SessionActions } from "./session-actions";

/** Members can enter a room from 15 minutes before it starts. */
const OPENS_EARLY_MS = 15 * 60 * 1000;

function canJoinNow(session: Session): boolean {
  if (session.status === "live") return true;
  return new Date(session.startsAt).getTime() - Date.now() <= OPENS_EARLY_MS;
}

/** One session in the schedule: when, what, and either Join or Remind me. Leaders also
 * get its share link, Mark complete and Delete. */
export function SessionCard({ session }: { session: Session }) {
  const { href, can } = useChurch();
  const isLeader = can("leader");
  const joinable = isLeader || canJoinNow(session);

  const live = session.status === "live";
  const start = new Date(session.startsAt);

  return (
    <Card className={cn("flex h-full flex-col gap-4", live && "border-action")}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          {/* A calendar leaf for scanning the list; the full time is in the text. */}
          <div
            aria-hidden
            className={cn(
              "flex w-14 shrink-0 flex-col items-center rounded-input border py-1.5",
              live ? "border-action bg-action text-on-action" : "border-line bg-bg",
            )}
          >
            <span className="text-label font-semibold uppercase">
              {start.toLocaleDateString(undefined, { month: "short" })}
            </span>
            <span className="font-display text-h2 leading-none">{start.getDate()}</span>
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex items-center gap-2">
              <CardEyebrow>{KIND_LABELS[session.kind]}</CardEyebrow>
              {live && <Badge tone="live">Live</Badge>}
            </div>
            <CardTitle className="font-display">{session.title}</CardTitle>
            <p className="text-small text-text-2">
              {formatSessionTime(session.startsAt)}
              {session.passage && ` · ${session.passage}`}
            </p>
            {live && (
              <p className="text-small font-semibold text-text">
                {startedLine(session.startedByName, session.startedAt)}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {session.status === "scheduled" && <RegisterButton sessionId={session.id} />}
          {session.status === "scheduled" && <AddToCalendar session={session} />}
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
              {live ? "Join live" : isLeader && session.status === "scheduled" ? "Start" : "Join"}
            </Link>
          ) : (
            <ReminderButton sessionId={session.id} />
          )}
        </div>
      </div>
      {isLeader && (
        <div className="border-t border-line pt-3">
          <SessionActions session={session} />
        </div>
      )}
    </Card>
  );
}
