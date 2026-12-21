"use client";

import type { Recording } from "@emmaus/shared";
import { Download, Pencil, Play } from "lucide-react";
import { useRef, useState } from "react";
import { Badge, Button, Card, CardTitle } from "@/components/ui";
import { useChurch } from "@/features/church/church-context";
import { formatDuration, formatSessionTime } from "@/lib/format";
import { useDownloadRecording, usePlaybackLink, useRecording } from "../api";
import { RecordingEditor } from "./recording-editor";

export function clock(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

const STATUS_LABELS: Record<Recording["status"], string> = {
  recording: "Recording",
  processing: "Processing",
  ready: "Ready",
  failed: "Failed",
};

/** What each state means for the person looking at it. No made-up percentages. */
const STATUS_HELP: Record<Recording["status"], string> = {
  recording: "Recording now. It is processed after the session ends.",
  processing: "Getting it ready to play. This page updates by itself when it is done.",
  ready: "",
  failed: "This one could not be processed. Leaders can delete it from Edit.",
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** When a recording is deleted on plans that keep them for a limited time, and how many
 * days are left, so people download it in time. */
function DeleteNotice({ expiresAt, admin }: { expiresAt: string; admin: boolean }) {
  const date = new Date(expiresAt);
  const days = Math.max(0, Math.ceil((date.getTime() - Date.now()) / DAY_MS));
  const left = days === 0 ? "today" : days === 1 ? "in 1 day" : `in ${days} days`;
  return (
    <p className={days <= 2 ? "text-small font-semibold text-warning" : "text-small text-text-2"}>
      Deleted {left}, on {date.toLocaleDateString(undefined, { day: "numeric", month: "short" })}.
      Download it to keep your own copy.
      {admin && " Upgrade your plan to keep recordings longer."}
    </p>
  );
}

/** One library item. Watch loads a private link and plays it in place, with chapters;
 * Download saves the file. */
export function RecordingCard({ recording }: { recording: Recording }) {
  const { can } = useChurch();
  const [watching, setWatching] = useState(false);
  const [editing, setEditing] = useState(false);
  const playback = usePlaybackLink(recording.id, watching);
  const download = useDownloadRecording(recording.id);
  const detail = useRecording(recording.id, watching || editing);
  const player = useRef<HTMLMediaElement | null>(null);
  const ready = recording.status === "ready";
  const isAudio = recording.contentType?.startsWith("audio/") ?? false;
  const details = [
    formatSessionTime(recording.startedAt),
    recording.durationSeconds !== null ? formatDuration(recording.durationSeconds) : null,
    recording.speaker,
    recording.seriesTitle,
  ].filter(Boolean);

  function jumpTo(seconds: number) {
    if (!player.current) return;
    player.current.currentTime = seconds;
    void player.current.play();
  }

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <CardTitle className="font-display">{recording.title}</CardTitle>
          <p className="text-small text-text-2">{details.join(" · ")}</p>
          {!recording.published && <Badge tone="warning">Hidden from members</Badge>}
          {recording.expiresAt && (
            <DeleteNotice expiresAt={recording.expiresAt} admin={can("admin")} />
          )}
        </div>
        <div className="flex shrink-0 gap-2">
          {can("leader") && (
            <Button
              size="sm"
              variant="ghost"
              aria-expanded={editing}
              onClick={() => setEditing((open) => !open)}
            >
              <Pencil size={16} aria-hidden /> Edit
            </Button>
          )}
          {ready ? (
            <>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => download.mutate()}
                disabled={download.isPending}
                aria-label={`Download ${recording.title}`}
              >
                <Download size={16} aria-hidden />
                <span className="max-sm:sr-only">Download</span>
              </Button>
              <Button size="sm" onClick={() => setWatching(true)} disabled={watching}>
                <Play size={16} aria-hidden /> {isAudio ? "Listen" : "Watch"}
              </Button>
            </>
          ) : (
            <Badge tone={recording.status === "failed" ? "error" : "warning"}>
              {STATUS_LABELS[recording.status]}
            </Badge>
          )}
        </div>
      </div>

      {!ready && (
        <p role="status" className="flex items-center gap-2 text-small text-text-2">
          {recording.status !== "failed" && (
            <span
              aria-hidden
              className="size-3 animate-spin rounded-full border-2 border-line border-t-action"
            />
          )}
          {STATUS_HELP[recording.status]}
        </p>
      )}

      {download.isError && <p className="text-small text-error">{download.error.message}</p>}
      {recording.description && <p className="text-body text-text-2">{recording.description}</p>}

      {watching && playback.isPending && <p className="text-small text-text-2">Loading…</p>}
      {playback.isError && <p className="text-small text-error">{playback.error.message}</p>}
      {playback.data &&
        (isAudio ? (
          <audio
            ref={(node) => {
              player.current = node;
            }}
            src={playback.data.url}
            controls
            autoPlay
            className="w-full"
          />
        ) : (
          <video
            ref={(node) => {
              player.current = node;
            }}
            src={playback.data.url}
            controls
            autoPlay
            className="aspect-video w-full rounded-input bg-black"
          />
        ))}
      {playback.data && detail.data && detail.data.chapters.length > 0 && (
        <ol className="flex flex-col gap-1" aria-label="Chapters">
          {detail.data.chapters.map((chapter) => (
            <li key={chapter.id}>
              <button
                type="button"
                className="text-small text-action hover:underline"
                onClick={() => jumpTo(chapter.startSeconds)}
              >
                {clock(chapter.startSeconds)} {chapter.title}
              </button>
            </li>
          ))}
        </ol>
      )}

      {editing && <RecordingEditor recording={recording} chapters={detail.data?.chapters} />}
    </Card>
  );
}
