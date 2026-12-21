"use client";

import { useConfirm } from "@/components/ui/dialog-provider";
import type { Chapter, Recording } from "@emmaus/shared";
import { useState, type FormEvent } from "react";
import { Button, Checkbox, Input, Select, Textarea } from "@/components/ui";
import { useUndoableRemove } from "@/components/ui/undo";
import { ErrorText } from "@/components/ui/spinner-text";
import {
  useAddChapter,
  useDeleteChapter,
  useDeleteRecording,
  useSeries,
  useUpdateRecording,
} from "../api";

/** "1:05:30", "5:30" or "330" to seconds; null when it cannot be read. */
function parseClock(text: string): number | null {
  const parts = text.trim().split(":").map(Number);
  if (parts.length > 3 || parts.some((part) => !Number.isInteger(part) || part < 0)) {
    return null;
  }
  return parts.reduce((total, part) => total * 60 + part, 0);
}

function clockLabel(seconds: number): string {
  const m = Math.floor(seconds / 60);
  return `${m}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Leaders: edit an item's details, its chapters, or delete it. */
export function RecordingEditor({
  recording,
  chapters,
}: {
  recording: Recording;
  chapters: Chapter[] | undefined;
}) {
  const series = useSeries();
  const update = useUpdateRecording(recording.id);
  const confirm = useConfirm();
  const remove = useDeleteRecording();
  const addChapter = useAddChapter(recording.id);
  const deleteChapter = useDeleteChapter(recording.id);
  const undo = useUndoableRemove();
  const [title, setTitle] = useState(recording.title);
  const [speaker, setSpeaker] = useState(recording.speaker ?? "");
  const [description, setDescription] = useState(recording.description ?? "");
  const [seriesId, setSeriesId] = useState(recording.seriesId ?? "");
  const [published, setPublished] = useState(recording.published);
  const [chapterTitle, setChapterTitle] = useState("");
  const [chapterAt, setChapterAt] = useState("");
  const [chapterError, setChapterError] = useState("");

  function save(event: FormEvent) {
    event.preventDefault();
    update.mutate({
      title: title.trim(),
      speaker: speaker.trim() || null,
      description: description.trim() || null,
      seriesId: seriesId || null,
      published,
    });
  }

  function saveChapter(event: FormEvent) {
    event.preventDefault();
    const startSeconds = parseClock(chapterAt);
    if (startSeconds === null) {
      setChapterError("Write the time as minutes:seconds, for example 12:30.");
      return;
    }
    setChapterError("");
    addChapter.mutate(
      { title: chapterTitle.trim(), startSeconds },
      {
        onSuccess: () => {
          setChapterTitle("");
          setChapterAt("");
        },
      },
    );
  }

  return (
    <div className="flex flex-col gap-5 border-t border-line pt-4">
      <form onSubmit={save} className="flex flex-col gap-3">
        <Input
          label="Title"
          required
          maxLength={160}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <Input
          label="Speaker (optional)"
          maxLength={120}
          value={speaker}
          onChange={(event) => setSpeaker(event.target.value)}
        />
        <Textarea
          label="Description (optional)"
          maxLength={2000}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
        <Select
          label="Series"
          value={seriesId}
          onChange={(event) => setSeriesId(event.target.value)}
        >
          <option value="">No series</option>
          {series.data?.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
        </Select>
        <Checkbox
          label="Members can see it"
          description="Turn off to keep it for leaders only."
          checked={published}
          onChange={(event) => setPublished(event.target.checked)}
        />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" size="sm" disabled={update.isPending}>
            Save
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={remove.isPending}
            onClick={async () => {
              const ok = await confirm({
                title: `Delete “${recording.title}”?`,
                body: "The file is removed for good. This cannot be undone.",
                confirmLabel: "Delete recording",
                danger: true,
              });
              if (ok) remove.mutate(recording.id);
            }}
          >
            Delete
          </Button>
        </div>
        {update.isSuccess && <p className="text-small text-text-2">Saved.</p>}
        {update.isError && <ErrorText>{update.error.message}</ErrorText>}
        {remove.isError && <ErrorText>{remove.error.message}</ErrorText>}
      </form>

      <div className="flex flex-col gap-3">
        <h3 className="text-body font-semibold">Chapters</h3>
        {chapters?.length === 0 && <p className="text-small text-text-2">No chapters yet.</p>}
        <ul className="flex flex-col gap-1">
          {chapters
            ?.filter((chapter) => !undo.hidden.has(chapter.id))
            .map((chapter) => (
              <li key={chapter.id} className="flex items-center justify-between gap-3">
                <span className="text-small">
                  {clockLabel(chapter.startSeconds)} · {chapter.title}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    undo.remove(chapter.id, "Chapter removed", (restore) =>
                      deleteChapter.mutate(chapter.id, { onError: restore }),
                    )
                  }
                >
                  Remove
                </Button>
              </li>
            ))}
        </ul>
        <form onSubmit={saveChapter} className="flex flex-wrap items-end gap-3">
          <Input
            label="Starts at"
            placeholder="12:30"
            required
            value={chapterAt}
            onChange={(event) => setChapterAt(event.target.value)}
          />
          <Input
            label="Chapter title"
            required
            maxLength={80}
            value={chapterTitle}
            onChange={(event) => setChapterTitle(event.target.value)}
          />
          <Button type="submit" size="sm" disabled={addChapter.isPending}>
            Add chapter
          </Button>
        </form>
        {chapterError && <ErrorText>{chapterError}</ErrorText>}
        {addChapter.isError && <ErrorText>{addChapter.error.message}</ErrorText>}
        {deleteChapter.isError && <ErrorText>{deleteChapter.error.message}</ErrorText>}
      </div>
    </div>
  );
}
