"use client";

import { useSessionRecordings } from "../api";
import { RecordingCard } from "./recording-card";

/** Recordings of one session, on the leader's session page. */
export function SessionRecordings({ sessionId }: { sessionId: string }) {
  const { data: recordings, isPending, isError, error } = useSessionRecordings(sessionId);

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-title">Recordings</h2>
      {isPending && <p className="text-body text-text-2">Loading…</p>}
      {isError && (
        <p role="alert" className="text-body text-error">
          {error.message}
        </p>
      )}
      {recordings?.length === 0 && (
        <p className="text-body text-text-2">
          Nothing recorded yet. Press Record inside the room while the session is live.
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {recordings?.map((recording) => (
          <li key={recording.id}>
            <RecordingCard recording={recording} />
          </li>
        ))}
      </ul>
    </section>
  );
}
