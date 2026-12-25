"use client";

import { useConfirm } from "@/components/ui/dialog-provider";
import type { SessionStatus } from "@emmaus/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge, Button, buttonStyles, Card, CardEyebrow, Checkbox, Notice } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { useChurch } from "@/features/church/church-context";
import { SessionQuestionBox } from "@/features/questions/components/session-question-box";
import { SessionQuizzes } from "@/features/quiz/components/session-quizzes";
import { SessionRecordings } from "@/features/recordings/components/session-recordings";
import { AttendancePanel } from "@/features/structure/components/attendance-panel";
import { formatSessionTime, startedLine } from "@/lib/format";
import { useCancelSession, useEndSession, useSession, useUpdateSession } from "../api";
import { KIND_LABELS } from "../kind-labels";
import { MemberEntrySelect } from "./member-entry-select";
import { Registrants } from "./registration-panel";
import { SessionActions } from "./session-actions";
import { SessionReschedule } from "./session-reschedule";

const STATUS_BADGES: Record<SessionStatus, { label: string; tone: "neutral" | "live" }> = {
  scheduled: { label: "Scheduled", tone: "neutral" },
  live: { label: "Live", tone: "live" },
  ended: { label: "Ended", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

/** A leader's page for one session: open the room, share it, mark it complete or delete
 * it, prepare quizzes, see recordings. */
export function SessionManage({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const { href } = useChurch();
  const { data: session, isPending, isError, error } = useSession(sessionId);
  const cancel = useCancelSession(sessionId);
  const confirm = useConfirm();
  const end = useEndSession(sessionId);
  const update = useUpdateSession(sessionId);

  if (isPending) return <LoadingText />;
  if (isError) return <ErrorText>{error.message}</ErrorText>;

  const badge = STATUS_BADGES[session.status];
  const actionError = cancel.error ?? end.error ?? update.error;

  async function handleCancel() {
    const ok = await confirm({
      title: "Cancel this session?",
      body: "Members will no longer see it. People with a reminder are told.",
      confirmLabel: "Cancel session",
      cancelLabel: "Keep it",
      danger: true,
    });
    if (!ok) return;
    cancel.mutate(false, { onSuccess: () => router.push(href("admin/sessions")) });
  }

  async function handleCancelSeries() {
    const ok = await confirm({
      title: "Cancel this and every later session in the series?",
      body: "Members will no longer see them.",
      confirmLabel: "Cancel the series",
      cancelLabel: "Keep them",
      danger: true,
    });
    if (!ok) return;
    cancel.mutate(true, { onSuccess: () => router.push(href("admin/sessions")) });
  }

  async function handleEnd() {
    const ok = await confirm({
      title: "End this session for everyone?",
      body: "Everyone leaves the room.",
      confirmLabel: "End session",
      danger: true,
    });
    if (!ok) return;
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

        {session.status === "live" && (
          <Notice tone="warning" title="This session is already live">
            {startedLine(session.startedByName, session.startedAt)}. Joining takes you into the
            same room; it does not start it again.
          </Notice>
        )}

        <div className="flex flex-wrap gap-2">
          {session.status !== "cancelled" && session.status !== "ended" && (
            <Link href={href(`sessions/${session.id}`)} className={buttonStyles("primary")}>
              {session.status === "live" ? "Join the live session" : "Start the session"}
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
        {session.status !== "cancelled" && session.status !== "ended" && (
          <div className="max-w-lg">
            <MemberEntrySelect
              membersWait={session.membersWait}
              disabled={update.isPending}
              onChange={(membersWait) => update.mutate({ membersWait })}
            />
          </div>
        )}
        {session.status !== "cancelled" && session.status !== "ended" && (
          <Checkbox
            label="Let guests join without an account"
            description="People who are not members can join from the share link with their name and email. You let them in from the waiting room. They are not members unless they create an account."
            checked={session.allowGuests}
            disabled={update.isPending}
            onChange={(event) => update.mutate({ allowGuests: event.target.checked })}
          />
        )}
        {actionError && <ErrorText>{actionError.message}</ErrorText>}
        <div className="border-t border-line pt-4">
          <SessionActions
            session={session}
            size="md"
            onDeleted={() => router.push(href("admin/sessions"))}
          />
        </div>
        {session.status === "scheduled" && <SessionReschedule session={session} />}
      </Card>

      {session.status !== "cancelled" && <Registrants sessionId={session.id} />}
      {session.status !== "cancelled" && (
        <AttendancePanel sessionId={session.id} title={session.title} />
      )}
      <SessionQuizzes sessionId={session.id} />
      {session.status !== "cancelled" && (
        <section className="flex flex-col gap-3">
          <h2 className="text-title">Questions for the study</h2>
          <p className="text-small text-text-2">
            Questions people sent in, before or during the session. Mark each one answered when it
            has been dealt with.
          </p>
          <SessionQuestionBox sessionId={session.id} isLeader />
        </section>
      )}
      <SessionRecordings sessionId={session.id} />
    </div>
  );
}
