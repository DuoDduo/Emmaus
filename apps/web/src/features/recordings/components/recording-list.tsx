"use client";

import { EmptyState } from "@/components/ui";
import { useRecordings } from "../api";
import { RecordingCard } from "./recording-card";

/** The library of saved meetings. */
export function RecordingList({ limit }: { limit?: number }) {
  const { data: recordings, isPending, isError, error } = useRecordings();

  if (isPending) return <p className="text-body text-text-2">Loading recordings…</p>;
  if (isError) {
    return (
      <p role="alert" className="text-body text-error">
        {error.message}
      </p>
    );
  }
  if (recordings.length === 0) {
    return (
      <EmptyState
        title="No recordings yet"
        description="Recorded studies and services appear here once they finish processing."
      />
    );
  }

  return (
    <ul className="grid gap-3 xl:grid-cols-2">
      {recordings.slice(0, limit).map((recording) => (
        <li key={recording.id}>
          <RecordingCard recording={recording} />
        </li>
      ))}
    </ul>
  );
}
