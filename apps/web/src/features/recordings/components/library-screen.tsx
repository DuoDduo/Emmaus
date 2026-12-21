"use client";

import { useConfirm } from "@/components/ui/dialog-provider";
import { MAX_UPLOAD_BYTES, UPLOAD_TYPES } from "@emmaus/shared";
import { useState, type FormEvent } from "react";
import { Button, Card, CardEyebrow, EmptyState, Input, Select } from "@/components/ui";
import { ErrorText, LoadingRows } from "@/components/ui/spinner-text";
import { useChurch } from "@/features/church/church-context";
import {
  useCreateSeries,
  useDeleteSeries,
  useRecordings,
  useSeries,
  useUploadMedia,
} from "../api";
import { RecordingCard } from "./recording-card";

type UploadType = (typeof UPLOAD_TYPES)[number];

function isUploadType(type: string): type is UploadType {
  return (UPLOAD_TYPES as readonly string[]).includes(type);
}

/** Leaders: add a sermon, song or video file to the library. */
function UploadCard() {
  const series = useSeries();
  const [progress, setProgress] = useState(0);
  const upload = useUploadMedia(setProgress);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [speaker, setSpeaker] = useState("");
  const [seriesId, setSeriesId] = useState("");
  const [problem, setProblem] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;
    const contentType = file.type;
    if (!isUploadType(contentType)) {
      setProblem("Choose an MP4 or WebM video, or an MP3, M4A or WebM audio file.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setProblem("Files can be up to 5 GB.");
      return;
    }
    setProblem("");
    setProgress(0);
    const form = event.currentTarget;
    upload.mutate(
      {
        file,
        contentType,
        title: title.trim() || file.name,
        speaker: speaker.trim() || undefined,
        seriesId: seriesId || undefined,
      },
      {
        onSuccess: () => {
          form.reset();
          setFile(null);
          setTitle("");
          setSpeaker("");
        },
      },
    );
  }

  return (
    <Card className="flex flex-col gap-4">
      <CardEyebrow>Add to the library</CardEyebrow>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1.5 text-small font-semibold">
          File (video or audio, up to 5 GB)
          <input
            type="file"
            required
            accept={UPLOAD_TYPES.join(",")}
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            className={
              "rounded-input border border-dashed border-line bg-bg p-3 text-small " +
              "font-normal file:mr-3 file:rounded-pill file:border-0 file:bg-chip " +
              "file:px-4 file:py-2 file:font-semibold file:text-text"
            }
          />
        </label>
        <Input
          label="Title"
          maxLength={160}
          placeholder={file?.name ?? "Sunday sermon"}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <Input
          label="Speaker (optional)"
          maxLength={120}
          value={speaker}
          onChange={(event) => setSpeaker(event.target.value)}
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
        <Button type="submit" disabled={!file || upload.isPending}>
          {upload.isPending ? `Uploading ${Math.round(progress * 100)}%` : "Upload"}
        </Button>
      </form>
      {upload.isPending && (
        <progress className="w-full" max={1} value={progress} aria-label="Upload progress" />
      )}
      {upload.isSuccess && <p className="text-small text-text-2">Added to the library.</p>}
      {problem && <ErrorText>{problem}</ErrorText>}
      {upload.isError && <ErrorText>{upload.error.message}</ErrorText>}
    </Card>
  );
}

/** Leaders: name and remove series. */
function SeriesCard() {
  const series = useSeries();
  const create = useCreateSeries();
  const confirm = useConfirm();
  const remove = useDeleteSeries();
  const [title, setTitle] = useState("");

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    create.mutate({ title: title.trim() }, { onSuccess: () => setTitle("") });
  }

  return (
    <Card className="flex flex-col gap-4">
      <CardEyebrow>Series</CardEyebrow>
      <ul className="flex flex-col gap-2">
        {series.data?.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-3">
            <span>
              <strong>{item.title}</strong>
              <span className="text-small text-text-2"> · {item.itemCount} items</span>
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                const ok = await confirm({
                  title: `Remove the series “${item.title}”?`,
                  body: "Its items stay in your library.",
                  confirmLabel: "Remove series",
                  danger: true,
                });
                if (ok) remove.mutate(item.id);
              }}
            >
              Remove
            </Button>
          </li>
        ))}
      </ul>
      <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
        <Input
          label="New series"
          maxLength={120}
          required
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <Button type="submit" disabled={create.isPending}>
          Add series
        </Button>
      </form>
      {create.isError && <ErrorText>{create.error.message}</ErrorText>}
      {remove.isError && <ErrorText>{remove.error.message}</ErrorText>}
    </Card>
  );
}

/** The church's library: series filter, items, and the leaders' tools. */
export function LibraryScreen() {
  const { can } = useChurch();
  const [seriesId, setSeriesId] = useState("");
  const [search, setSearch] = useState("");
  const series = useSeries();
  const items = useRecordings(seriesId || undefined);
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = (items.data ?? []).filter((item) => {
    if (words.length === 0) return true;
    const text = [item.title, item.speaker, item.seriesTitle, item.sessionTitle, item.description]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return words.every((word) => text.includes(word));
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1 basis-64">
            <Input
              label="Search the library"
              type="search"
              placeholder="Title, speaker or series"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          {series.data && series.data.length > 0 && (
            <div className="w-full max-w-xs">
              <Select
                label="Series"
                value={seriesId}
                onChange={(event) => setSeriesId(event.target.value)}
              >
                <option value="">Everything</option>
                {series.data.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title} ({item.itemCount})
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>
        {items.isPending && <LoadingRows label="Loading the library…" />}
        {items.isError && <ErrorText>{items.error.message}</ErrorText>}
        {items.data?.length === 0 && (
          <EmptyState
            title="Nothing here yet"
            description="Recorded studies, services and uploaded sermons appear here."
          />
        )}
        {items.isSuccess && items.data.length > 0 && shown.length === 0 && (
          <EmptyState
            title="Nothing matches your search"
            description="Try another word, or clear the search to see everything."
          />
        )}
        {words.length > 0 && shown.length > 0 && (
          <p role="status" className="text-small text-text-2">
            {shown.length} of {items.data?.length} {items.data?.length === 1 ? "item" : "items"}
          </p>
        )}
        <ul className="grid gap-3">
          {shown.map((recording) => (
            <li key={recording.id}>
              <RecordingCard recording={recording} />
            </li>
          ))}
        </ul>
      </div>
      {can("leader") && (
        <aside className="flex flex-col gap-4">
          <UploadCard />
          <SeriesCard />
        </aside>
      )}
    </div>
  );
}
