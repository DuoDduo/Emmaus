"use client";

import type { BibleNote } from "@emmaus/shared";
import { Bookmark } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button, Card, CardEyebrow, EmptyState, Input, Textarea } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { useBiblePassage } from "@/features/room/bible-api";
import { TranslationSelect } from "@/features/room/components/translation-select";
import { useBibleNotes, useCreateBibleNote, useDeleteBibleNote, useUpdateBibleNote } from "../api";

function NoteRow({ note, onOpen }: { note: BibleNote; onOpen: (reference: string) => void }) {
  const update = useUpdateBibleNote();
  const remove = useDeleteBibleNote();
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState(note.body ?? "");

  return (
    <li className="flex flex-col gap-2 border-b border-line pb-3">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          className="text-left font-semibold text-action hover:underline"
          onClick={() => onOpen(note.reference)}
        >
          {note.body === null && (
            <Bookmark size={14} aria-label="Bookmark" className="mr-1 inline" />
          )}
          {note.reference}
        </button>
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" onClick={() => setEditing((open) => !open)}>
            {editing ? "Close" : "Edit"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={remove.isPending}
            onClick={() => remove.mutate(note.id)}
          >
            Remove
          </Button>
        </div>
      </div>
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
          <Button type="submit" size="sm" disabled={update.isPending}>
            Save note
          </Button>
        </form>
      )}
      {update.isError && <ErrorText>{update.error.message}</ErrorText>}
      {remove.isError && <ErrorText>{remove.error.message}</ErrorText>}
    </li>
  );
}

/** Read any passage, bookmark it, and keep private notes on it. */
export function BibleReader() {
  const [draft, setDraft] = useState("Luke 24:13-35");
  const [reference, setReference] = useState("Luke 24:13-35");
  const [noteText, setNoteText] = useState("");
  const passage = useBiblePassage(reference);
  const notes = useBibleNotes();
  const create = useCreateBibleNote();

  function open(next: string) {
    setDraft(next);
    setReference(next);
  }

  function go(event: FormEvent) {
    event.preventDefault();
    if (draft.trim()) setReference(draft.trim());
  }

  function save(body?: string) {
    create.mutate(
      { reference, body: body?.trim() || undefined },
      { onSuccess: () => setNoteText("") },
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <Card className="flex flex-col gap-4">
        <form onSubmit={go} className="flex flex-wrap items-end gap-3">
          <Input
            label="Passage"
            placeholder="Luke 24:13-35"
            maxLength={60}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <Button type="submit">Read</Button>
          <TranslationSelect />
        </form>

        <h2 className="font-display text-h2" aria-live="polite">
          {passage.data?.reference || reference}
        </h2>
        {passage.isLoading && <LoadingText />}
        {passage.isError && <ErrorText>{passage.error.message}</ErrorText>}
        {passage.data && (
          <>
            <p className="whitespace-pre-line text-body leading-relaxed">{passage.data.text}</p>
            {passage.data.copyright && (
              <p className="text-small text-text-2">{passage.data.copyright}</p>
            )}
          </>
        )}

        <div className="flex flex-col gap-3 border-t border-line pt-4">
          <Textarea
            label="Your note on this passage (only you can see it)"
            maxLength={4000}
            value={noteText}
            onChange={(event) => setNoteText(event.target.value)}
          />
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => save(noteText)} disabled={!noteText.trim() || create.isPending}>
              Save note
            </Button>
            <Button variant="secondary" onClick={() => save()} disabled={create.isPending}>
              <Bookmark size={16} aria-hidden /> Bookmark
            </Button>
          </div>
          {create.isSuccess && <p className="text-small text-text-2">Saved.</p>}
          {create.isError && <ErrorText>{create.error.message}</ErrorText>}
        </div>
      </Card>

      <Card className="flex flex-col gap-4">
        <CardEyebrow>My notes and bookmarks</CardEyebrow>
        {notes.isPending && <LoadingText />}
        {notes.isError && <ErrorText>{notes.error.message}</ErrorText>}
        {notes.data?.length === 0 && (
          <EmptyState
            title="Nothing saved yet"
            description="Bookmark a passage or write a note, and it is kept here."
          />
        )}
        <ul className="flex flex-col gap-3">
          {notes.data?.map((note) => (
            <NoteRow key={note.id} note={note} onOpen={open} />
          ))}
        </ul>
      </Card>
    </div>
  );
}
