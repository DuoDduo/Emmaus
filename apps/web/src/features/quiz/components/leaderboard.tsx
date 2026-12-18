"use client";

import { Card, CardEyebrow } from "@/components/ui";
import { useLeaderboard } from "../api";

/** Quiz results: rank, name and points. */
export function Leaderboard({ quizId }: { quizId: string }) {
  const { data: entries, isPending, isError, error } = useLeaderboard(quizId);

  return (
    <Card className="flex flex-col gap-3">
      <CardEyebrow>Quiz results</CardEyebrow>

      {isPending && <p className="text-body text-text-2">Counting answers…</p>}
      {isError && <p className="text-body text-error">{error.message}</p>}

      {entries && (
        <ol className="flex flex-col divide-y divide-line">
          {entries.map((entry, index) => (
            <li key={entry.profileId} className="flex items-center gap-3 py-2">
              <span className="w-6 text-small font-semibold text-text-2">{index + 1}</span>
              <span className="flex-1 text-body text-text">{entry.displayName}</span>
              <span className="text-body font-semibold text-text">{entry.points}</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
