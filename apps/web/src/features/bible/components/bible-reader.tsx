"use client";

import {
  adjacentChapter,
  passagePosition,
  passageReference,
  type BibleNote,
  type NavigationMode,
} from "@emmaus/shared";
import { Bookmark, ChevronLeft, ChevronRight, CircleCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, EmptyState, Textarea } from "@/components/ui";
import { useUndoableRemove } from "@/components/ui/undo";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import {
  useBiblePassage,
  useChosenTranslation,
  useTranslationName,
} from "@/features/room/bible-api";
import { ScriptureText } from "@/features/room/components/scripture-text";
import { useScriptureStepper } from "@/features/room/use-scripture-stepper";
import { cn } from "@/lib/cn";
import { useBibleNotes, useCreateBibleNote, useDeleteBibleNote, useUpdateBibleNote } from "../api";
import { FIRST_PASSAGE, readLastPassage, saveLastPassage } from "../last-read";
import { ReaderBar } from "./reader-bar";

const SAVED = "inline-flex items-center gap-1.5 text-small text-success";
const NOTES_COLUMN = cn(
  "flex flex-col gap-4",
  "lg:sticky lg:top-44 lg:max-h-[calc(100dvh-13rem)] lg:self-start",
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

/** The chapter, verse or range on either side of what is being read. */
function Steps({
  reference,
  translation,
  onOpen,
}: {
  reference: string;
  translation: string;
  onOpen: (reference: string) => void;
}) {
  const stepper = useScriptureStepper(translation);
  const position = passagePosition(reference);
  if (!position) return null;
  const mode: NavigationMode = position.end ? "range" : position.start ? "verse" : "chapter";
  const unit = { chapter: "chapter", verse: "verse", range: "verses" }[mode];

  async function move(direction: 1 | -1) {
    const next = await stepper.step(position!, mode, direction);
    if (next) onOpen(passageReference(next));
  }

  return (
    <nav aria-label="Around this passage" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {([-1, 1] as const).map((direction) => {
          const chapter = adjacentChapter(position, direction);
          const label = direction === -1 ? "Previous" : "Next";
          return (
            <Button
              key={direction}
              variant="secondary"
              size="sm"
              disabled={stepper.busy || (mode === "chapter" && !chapter)}
              onClick={() => void move(direction)}
            >
              {direction === -1 && <ChevronLeft size={16} aria-hidden />}
              {mode === "chapter" && chapter ? passageReference(chapter) : `${label} ${unit}`}
              {direction === 1 && <ChevronRight size={16} aria-hidden />}
            </Button>
          );
        })}
      </div>
      {stepper.error && <ErrorText>{stepper.error}</ErrorText>}
    </nav>
  );
}

/**
 * Read any passage, bookmark it, and keep private notes on it. Getting somewhere comes
 * first, in a bar that stays in view; the passage is then set like a printed page: one calm
 * column, the Scripture serif, nothing around it.
 */
export function BibleReader() {
  const [reference, setReference] = useState(FIRST_PASSAGE);
  const [noteText, setNoteText] = useState("");
  const [translation] = useChosenTranslation();
  const passage = useBiblePassage(reference);
  const translationName = useTranslationName(passage.data?.bibleId);
  const notes = useBibleNotes();
  const removeNote = useDeleteBibleNote();
  const undo = useUndoableRemove();
  const create = useCreateBibleNote();
  const top = useRef<HTMLDivElement>(null);
  const shownReference = passage.data?.reference || reference;
  const position = passagePosition(reference);

  // After the first paint, because the server cannot know where this person was.
  useEffect(() => setReference(readLastPassage()), []);

  function open(next: string) {
    setReference(next);
    create.reset();
    // Only a passage that can be found again is worth coming back to.
    if (passagePosition(next)) saveLastPassage(next);
    top.current?.scrollIntoView({ block: "start" });
  }

  function save(body?: string) {
    create.mutate(
      { reference, body: body?.trim() || undefined },
      { onSuccess: () => setNoteText("") },
    );
  }

  return (
    <div ref={top} className="flex scroll-mt-16 flex-col gap-4 lg:gap-8">
      <ReaderBar reference={reference} translation={translation} onOpen={open} />
      <div className="grid gap-10 pt-3 lg:pt-0 lg:grid-cols-[minmax(0,1fr)_20rem] xl:gap-16">
        <div className="flex min-w-0 flex-col gap-8">
          <article className="flex max-w-[40rem] flex-col gap-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 className="font-display text-h2 sm:text-h1" aria-live="polite">
                {shownReference}
              </h2>
              {translationName && (
                <span className="text-small font-semibold text-text-2">{translationName}</span>
              )}
            </div>
            {position?.start && (
              <Button
                variant="secondary"
                size="sm"
                className="self-start"
                onClick={() =>
                  open(passageReference({ book: position.book, chapter: position.chapter }))
                }
              >
                Read the whole chapter
              </Button>
            )}
            {passage.isLoading && <LoadingText>Opening the passage…</LoadingText>}
            {passage.isError && <ErrorText>{passage.error.message}</ErrorText>}
            {passage.data && (
              <>
                <ScriptureText text={passage.data.text} />
                {passage.data.copyright && (
                  <p className="border-t border-line pt-3 text-small text-text-2">
                    {passage.data.copyright}
                  </p>
                )}
              </>
            )}
            <Steps reference={reference} translation={translation} onOpen={open} />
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
              <Button
                onClick={() => save(noteText)}
                disabled={!noteText.trim() || create.isPending}
              >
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
    </div>
  );
}
