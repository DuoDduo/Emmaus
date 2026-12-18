"use client";

import type { Recording } from "@emmaus/shared";
import { Play } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, CardTitle } from "@/components/ui";
import { formatDuration, formatSessionTime } from "@/lib/format";
import { usePlaybackLink } from "../api";

/** One saved meeting. Pressing Watch loads a private link and plays it in place. */
export function RecordingCard({ recording }: { recording: Recording }) {
  const [watching, setWatching] = useState(false);
  const playback = usePlaybackLink(recording.id, watching);
  const ready = recording.status === "ready";

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <CardTitle className="font-display">{recording.sessionTitle}</CardTitle>
          <p className="text-small text-text-2">
            {formatSessionTime(recording.startedAt)}
            {recording.durationSeconds !== null &&
              ` · ${formatDuration(recording.durationSeconds)}`}
          </p>
        </div>
        {ready ? (
          <Button size="sm" onClick={() => setWatching(true)} disabled={watching}>
            <Play size={16} aria-hidden /> Watch
          </Button>
        ) : (
          <Badge tone="warning">{recording.status}</Badge>
        )}
      </div>

      {watching && playback.isPending && <p className="text-small text-text-2">Loading…</p>}
      {playback.isError && <p className="text-small text-error">{playback.error.message}</p>}
      {playback.data && (
        <video
          src={playback.data.url}
          controls
          autoPlay
          className="aspect-video w-full rounded-input bg-black"
        />
      )}
    </Card>
  );
}
