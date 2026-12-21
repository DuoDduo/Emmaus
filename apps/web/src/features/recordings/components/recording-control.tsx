"use client";

import { useIsRecording } from "@livekit/components-react";
import { Circle, Square } from "lucide-react";
import { Badge, Button, Card, CardEyebrow } from "@/components/ui";
import { useSessionRecordings, useStartRecording, useStopRecording } from "../api";

interface RecordingControlProps {
  sessionId: string;
  isLeader: boolean;
  /** A small button for the room's top bar, so it is always in view on phones. */
  compact?: boolean;
}

/**
 * Inside the room. Leaders start and stop recording; everyone else sees a
 * "Recording" badge while it runs (LiveKit tells every browser).
 */
export function RecordingControl({ sessionId, isLeader, compact }: RecordingControlProps) {
  const isRecording = useIsRecording();
  const recordings = useSessionRecordings(sessionId, isLeader);
  const start = useStartRecording();
  const stop = useStopRecording();

  if (!isLeader) {
    return isRecording ? (
      <Badge tone="live" className="self-start">
        Recording
      </Badge>
    ) : null;
  }

  const active = recordings.data?.find((recording) => recording.status === "recording");
  const error = start.error ?? stop.error;

  if (compact) {
    return active ? (
      <Button
        variant="danger"
        size="sm"
        disabled={stop.isPending}
        onClick={() => stop.mutate(active.id)}
        aria-label="Stop recording"
        title={error?.message}
      >
        <Square size={14} aria-hidden /> Stop
      </Button>
    ) : (
      <Button
        size="sm"
        disabled={start.isPending}
        onClick={() => start.mutate(sessionId)}
        aria-label="Record this session"
        title={error?.message}
      >
        <Circle size={14} aria-hidden /> Record
      </Button>
    );
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <CardEyebrow>Recording</CardEyebrow>
          <p className="text-small text-text-2">
            {active ? "Saving this session to the library." : "Save this session to watch later."}
          </p>
        </div>
        {active ? (
          <Button
            variant="danger"
            size="sm"
            disabled={stop.isPending}
            onClick={() => stop.mutate(active.id)}
          >
            <Square size={14} aria-hidden /> Stop
          </Button>
        ) : (
          <Button size="sm" disabled={start.isPending} onClick={() => start.mutate(sessionId)}>
            <Circle size={14} aria-hidden /> Record
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-small text-error">
          {error.message}
        </p>
      )}
    </Card>
  );
}
