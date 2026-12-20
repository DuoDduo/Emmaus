"use client";

import Link from "next/link";
import { buttonStyles, Card } from "@/components/ui";
import { useChurch } from "@/features/church/church-context";
import { useJoinToken, useSession } from "@/features/sessions/api";
import { RoomView } from "./room-view";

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

  if (!session.data || !join.data) {
    return (
      <p role="status" className="px-5 py-16 text-center text-body text-text-2">
        Getting your seat ready…
      </p>
    );
  }

  return <RoomView session={session.data} join={join.data} />;
}
