"use client";

import type { BibleNote } from "@emmaus/shared";
import { Bookmark, CircleCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button, EmptyState, Input, Textarea } from "@/components/ui";
import { useUndoableRemove } from "@/components/ui/undo";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { useBiblePassage } from "@/features/room/bible-api";
import { TranslationSelect } from "@/features/room/components/translation-select";
import { cn } from "@/lib/cn";
import { useBibleNotes, useCreateBibleNote, useDeleteBibleNote, useUpdateBibleNote } from "../api";

const SAVED = "inline-flex items-center gap-1.5 text-small text-success";
const NOTES_COLUMN = cn(
  "flex flex-col gap-4",
  "lg:sticky lg:top-24 lg:max-h-[calc(100dvh-8rem)] lg:self-start",
);

function NoteRow({
  note,
  current,
  onOpen,
  onRemove,
}: {
  note: BibleNote;
  current: boolean;
  onOpen: (reference: string) => void;
  onRemove: () => void;
}) {
  const update = useUpdateBibleNote();
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState(note.body ?? "");

  return (
    <li
      className={cn(
        "flex flex-col gap-2 border-l-2 py-1 pl-4",
        current ? "border-action" : "border-line",
      )}
    >
      <button
        type="button"
        aria-current={current ? "true" : undefined}
        className="self-start text-left font-semibold text-link hover:underline"
        onClick={() => onOpen(note.reference)}
      >
        {note.body === null && (
          <Bookmark size={14} aria-label="Bookmark" className="mr-1 inline" />
        )}
        {note.reference}
      </button>
      {!editing && note.body && (
        <p className="whitespace-pre-line text-small text-text-2">{note.body}</p>
      )}
      {editing && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            update.mutate(
              { id: note.id, body: body.trim() || null },
              { onSuccess: () => setEditing(false) },
            );
          }}
        >
          <Textarea
            label="Edit note"
            maxLength={4000}
            value={body}
            onChange={(event) => setBody(event.target.value)}
          />
          <Button type="submit" size="sm" className="self-start" disabled={update.isPending}>
            Save note
          </Button>
        </form>
      )}
      <div className="-ml-3 flex flex-wrap gap-1">
        <Button size="sm" variant="ghost" onClick={() => setEditing((open) => !open)}>
          {editing ? "Close" : "Edit"}
        </Button>
        <Button size="sm" variant="ghost" onClick={onRemove}>
          Remove
        </Button>
      </div>
      {update.isError && <ErrorText>{update.error.message}</ErrorText>}
    </li>
  );
}

/**
 * Read any passage, bookmark it, and keep private notes on it. The passage is
 * set like a printed page: one calm column, the Scripture serif, nothing around it.
 */
export function BibleReader() {
  const [draft, setDraft] = useState("Luke 24:13-35");
  const [reference, setReference] = useState("Luke 24:13-35");
  const [noteText, setNoteText] = useState("");
  const passage = useBiblePassage(reference);
  const notes = useBibleNotes();
  const removeNote = useDeleteBibleNote();
  const undo = useUndoableRemove();
  const create = useCreateBibleNote();
  const shownReference = passage.data?.reference || reference;

  function open(next: string) {
    setDraft(next);
    setReference(next);
    create.reset();
  }

  function go(event: FormEvent) {
    event.preventDefault();
    if (draft.trim()) open(draft.trim());
  }

  function save(body?: string) {
    create.mutate(
      { reference, body: body?.trim() || undefined },
      { onSuccess: () => setNoteText("") },
    );
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] xl:gap-16">
      <div className="flex min-w-0 flex-col gap-8">
        <form
          onSubmit={go}
          className={cn(
            "grid gap-3 rounded-card border border-line bg-surface p-4",
            "sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end",
            "xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,16rem)]",
          )}
        >
          <Input
            label="Passage"
            hint="A book, chapter and verses, e.g. John 3:16 or Psalm 23"
            placeholder="Luke 24:13-35"
            maxLength={60}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <Button type="submit" className="h-12">
            Read
          </Button>
          <div className="sm:col-span-2 xl:col-span-1">
            <TranslationSelect />
          </div>
        </form>

        <article className="flex max-w-[40rem] flex-col gap-5">
          <h2 className="font-display text-h1" aria-live="polite">
            {shownReference}
          </h2>
          {passage.isLoading && <LoadingText>Opening the passage…</LoadingText>}
          {passage.isError && <ErrorText>{passage.error.message}</ErrorText>}
          {passage.data && (
            <>
              <p className="whitespace-pre-line font-display text-scripture text-text">
                {passage.data.text}
              </p>
              {passage.data.copyright && (
                <p className="border-t border-line pt-3 text-small text-text-2">
                  {passage.data.copyright}
                </p>
              )}
            </>
          )}
        </article>

        <section
          aria-labelledby="note-heading"
          className="flex max-w-[40rem] flex-col gap-3 rounded-card bg-panel p-5"
        >
          <h3 id="note-heading" className="text-title">
            Your note on {shownReference}
          </h3>
          <Textarea
            label="Note (only you can see it)"
            maxLength={4000}
            value={noteText}
            onChange={(event) => {
              setNoteText(event.target.value);
              if (create.isSuccess) create.reset();
            }}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => save(noteText)} disabled={!noteText.trim() || create.isPending}>
              Save note
            </Button>
            <Button variant="secondary" onClick={() => save()} disabled={create.isPending}>
              <Bookmark size={16} aria-hidden /> Bookmark
            </Button>
            {create.isSuccess && (
              <p role="status" className={SAVED}>
                <CircleCheck size={16} aria-hidden /> Saved to your notes
              </p>
            )}
          </div>
          {create.isError && <ErrorText>{create.error.message}</ErrorText>}
        </section>
      </div>

      <aside aria-labelledby="notes-heading" className={NOTES_COLUMN}>
        <h2
          id="notes-heading"
          className="font-sans text-label font-semibold uppercase text-text-2"
        >
          My notes and bookmarks
        </h2>
        {notes.isPending && <LoadingText />}
        {notes.isError && <ErrorText>{notes.error.message}</ErrorText>}
        {removeNote.isError && <ErrorText>{removeNote.error.message}</ErrorText>}
        {notes.data?.length === 0 && (
          <EmptyState
            title="Nothing saved yet"
            description="Bookmark a passage or write a note, and it is kept here."
          />
        )}
        <ul className="flex flex-col gap-5 overflow-y-auto">
          {notes.data
            ?.filter((note) => !undo.hidden.has(note.id))
            .map((note) => (
              <NoteRow
                key={note.id}
                note={note}
                current={note.reference === reference}
                onOpen={open}
                onRemove={() =>
                  undo.remove(
                    note.id,
                    note.body === null ? "Bookmark removed" : "Note removed",
                    (restore) => removeNote.mutate(note.id, { onError: restore }),
                  )
                }
              />
            ))}
        </ul>
      </aside>
    </div>
  );
}
