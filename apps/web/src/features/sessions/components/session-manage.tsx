"use client";

import type { SessionStatus } from "@emmaus/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge, Button, buttonStyles, Card, CardEyebrow } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { useChurch } from "@/features/church/church-context";
import { SessionQuizzes } from "@/features/quiz/components/session-quizzes";
import { SessionRecordings } from "@/features/recordings/components/session-recordings";
import { AttendancePanel } from "@/features/structure/components/attendance-panel";
import { formatSessionTime } from "@/lib/format";
import { useCancelSession, useEndSession, useSession } from "../api";
import { KIND_LABELS } from "../kind-labels";
import { Registrants } from "./registration-panel";
import { SessionReschedule } from "./session-reschedule";

const STATUS_BADGES: Record<SessionStatus, { label: string; tone: "neutral" | "live" }> = {
  scheduled: { label: "Scheduled", tone: "neutral" },
  live: { label: "Live", tone: "live" },
  ended: { label: "Ended", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

/** A leader's page for one session: open the room, prepare quizzes, see recordings. */
export function SessionManage({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const { href } = useChurch();
  const { data: session, isPending, isError, error } = useSession(sessionId);
  const cancel = useCancelSession(sessionId);
  const end = useEndSession(sessionId);

  if (isPending) return <LoadingText />;
  if (isError) return <ErrorText>{error.message}</ErrorText>;

  const badge = STATUS_BADGES[session.status];
  const actionError = cancel.error ?? end.error;

  function handleCancel() {
    if (!window.confirm("Cancel this session? Members will no longer see it.")) return;
    cancel.mutate(false, { onSuccess: () => router.push(href("admin/sessions")) });
  }

  function handleCancelSeries() {
    const question = "Cancel this session and every later one in the series?";
    if (!window.confirm(question)) return;
    cancel.mutate(true, { onSuccess: () => router.push(href("admin/sessions")) });
  }

  function handleEnd() {
    if (!window.confirm("End this session for everyone?")) return;
    end.mutate();
  }

  return (
    <div className="flex flex-col gap-8">
      <Card className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <CardEyebrow>{KIND_LABELS[session.kind]}</CardEyebrow>
          <Badge tone={badge.tone}>{badge.label}</Badge>
        </div>
        <h2 className="font-display text-h2">{session.title}</h2>
        <p className="text-body text-text-2">
          {formatSessionTime(session.startsAt)}
          {session.passage && ` · ${session.passage}`}
        </p>
        {session.description && <p className="text-body">{session.description}</p>}

        <div className="flex flex-wrap gap-2">
          {session.status !== "cancelled" && session.status !== "ended" && (
            <Link href={href(`sessions/${session.id}`)} className={buttonStyles("primary")}>
              Open the room
            </Link>
          )}
          {session.status === "live" && (
            <Button variant="secondary" onClick={handleEnd} disabled={end.isPending}>
              End session
            </Button>
          )}
          {session.status === "scheduled" && (
            <Button variant="danger" onClick={handleCancel} disabled={cancel.isPending}>
              Cancel session
            </Button>
          )}
          {session.status === "scheduled" && session.recurrenceId && (
            <Button variant="ghost" onClick={handleCancelSeries} disabled={cancel.isPending}>
              Cancel this and later weeks
            </Button>
          )}
        </div>
        {actionError && <ErrorText>{actionError.message}</ErrorText>}
        {session.status === "scheduled" && <SessionReschedule session={session} />}
      </Card>

      {session.status !== "cancelled" && <Registrants sessionId={session.id} />}
      {session.status !== "cancelled" && <AttendancePanel sessionId={session.id} />}
      <SessionQuizzes sessionId={session.id} />
      <SessionRecordings sessionId={session.id} />
    </div>
  );
}
