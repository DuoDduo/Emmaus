"use client";

import Link from "next/link";
import { buttonStyles, Card } from "@/components/ui";
import { useChurch } from "@/features/church/church-context";
import { useJoinToken, useSession } from "@/features/sessions/api";
import { formatSessionTime } from "@/lib/format";
import { RoomView } from "./room-view";

const planned = (startsAt?: string) =>
  startsAt ? ` It is planned for ${formatSessionTime(startsAt)}.` : "";

/** Loads the session and a join token, then opens the room. */
export function RoomScreen({ sessionId }: { sessionId: string }) {
  const { href } = useChurch();
  const session = useSession(sessionId);
  const join = useJoinToken(sessionId);

  const error = session.error ?? join.error;
  if (error) {
    return (
      <main className="mx-auto max-w-md px-5 py-16">
        <Card className="flex flex-col gap-4">
          <p className="font-display text-title">We could not open this room</p>
          <p className="text-body text-text-2">{error.message}</p>
          <Link href={href("schedule")} className={buttonStyles("secondary")}>
            Back to the schedule
          </Link>
        </Card>
      </main>
    );
  }

  if (join.data?.status === "waiting") {
    const early = join.data.reason === "not_started";
    const title = session.data?.title ?? "This session";
    return (
      <main className="mx-auto max-w-md px-5 py-16">
        <Card className="flex flex-col gap-4">
          <p className="font-display text-title">
            {early ? "Starting soon" : "Waiting for a leader to let you in"}
          </p>
          <p role="status" className="text-body text-text-2">
            {early
              ? `${title} has not started yet.${planned(session.data?.startsAt)} Keep this ` +
                "page open: it takes you in by itself when a leader starts it."
              : `A leader of ${title} needs to let you in. Keep this page ` +
                "open: it takes you in by itself."}
          </p>
          <Link href={href("schedule")} className={buttonStyles("secondary")}>
            Back to the schedule
          </Link>
        </Card>
      </main>
    );
  }

  if (!session.data || !join.data?.token || !join.data.url) {
    return (
      <p role="status" className="px-5 py-16 text-center text-body text-text-2">
        Getting your seat ready…
      </p>
    );
  }

  return (
    <RoomView
      session={session.data}
      join={{
        token: join.data.token,
        url: join.data.url,
        startMuted: join.data.startMuted ?? true,
      }}
    />
  );
}
