"use client";

import type { SessionStatus } from "@emmaus/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge, Button, buttonStyles, Card, CardEyebrow } from "@/components/ui";
import { SessionQuizzes } from "@/features/quiz/components/session-quizzes";
import { SessionRecordings } from "@/features/recordings/components/session-recordings";
import { formatSessionTime } from "@/lib/format";
import { useCancelSession, useSession } from "../api";
import { KIND_LABELS } from "../kind-labels";

const STATUS_BADGES: Record<SessionStatus, { label: string; tone: "neutral" | "live" }> = {
  scheduled: { label: "Scheduled", tone: "neutral" },
  live: { label: "Live", tone: "live" },
  ended: { label: "Ended", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

/** A leader's page for one session: open the room, prepare quizzes, see recordings. */
export function SessionManage({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const { data: session, isPending, isError, error } = useSession(sessionId);
  const cancel = useCancelSession(sessionId);

  if (isPending) return <p className="text-body text-text-2">Loading…</p>;
  if (isError) {
    return (
      <p role="alert" className="text-body text-error">
        {error.message}
      </p>
    );
  }

  const badge = STATUS_BADGES[session.status];

  function handleCancel() {
    if (!window.confirm("Cancel this session? Members will no longer see it.")) return;
    cancel.mutate(undefined, { onSuccess: () => router.push("/schedule") });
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

        <div className="flex flex-wrap gap-2">
          {session.status !== "cancelled" && session.status !== "ended" && (
            <Link href={`/sessions/${session.id}`} className={buttonStyles("primary")}>
              Open the room
            </Link>
          )}
          {session.status === "scheduled" && (
            <Button variant="danger" onClick={handleCancel} disabled={cancel.isPending}>
              Cancel session
            </Button>
          )}
        </div>
        {cancel.isError && (
          <p role="alert" className="text-small text-error">
            {cancel.error.message}
          </p>
        )}
      </Card>

      <SessionQuizzes sessionId={session.id} />
      <SessionRecordings sessionId={session.id} />
    </div>
  );
}
