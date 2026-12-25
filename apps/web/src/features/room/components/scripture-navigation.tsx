"use client";

import {
  adjacentChapter,
  BOOKS,
  passagePosition,
  passageReference,
  type NavigationMode,
  type PassagePosition,
} from "@emmaus/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Button, Input, Select } from "@/components/ui";
import { useBibleSource } from "../bible-api";
import { useScriptureStepper } from "../use-scripture-stepper";

/** Select locally first. Only Present and the live stage controls publish to the room. */
export function ScriptureNavigation({
  reference,
  translation,
  onPresent,
  onStop,
  presenting,
}: {
  reference: string | null;
  translation: string;
  onPresent: (reference: string) => Promise<void>;
  onStop: () => Promise<void>;
  presenting: boolean;
}) {
  const [position, setPosition] = useState<PassagePosition>(
    () => passagePosition(reference ?? "") ?? { book: 0, chapter: 1 },
  );
  const [mode, setMode] = useState<NavigationMode>("chapter");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const { key, get } = useBibleSource();
  const book = BOOKS[position.book]!;
  const verses = useQuery({
    queryKey: ["bible-verses", key, translation, book.id, position.chapter],
    queryFn: () => {
      const params = new URLSearchParams({ book: book.id, chapter: String(position.chapter) });
      if (translation) params.set("bible", translation);
      return get<{ verses: number[] }>(`/bible/verses?${params}`);
    },
    enabled: mode !== "chapter",
    staleTime: 3600000,
    retry: false,
  });
  const stepper = useScriptureStepper(translation);
  useEffect(() => {
    const next = passagePosition(reference ?? "");
    if (next) {
      setPosition(next);
      setMode(next.end && next.end !== next.start ? "range" : next.start ? "verse" : "chapter");
    }
  }, [reference]);

  function selectPosition(next: PassagePosition, nextMode = mode) {
    setError(undefined);
    setMode(nextMode);
    setPosition(nextMode === "chapter" ? { book: next.book, chapter: next.chapter } : next);
  }
  function jump(event: FormEvent) {
    event.preventDefault();
    const next = passagePosition(search);
    if (!next) return setError("Enter a reference such as John 3:16-18.");
    setMode(next.end ? "range" : next.start ? "verse" : "chapter");
    setPosition(next);
    setSearch("");
    setError(undefined);
  }
  async function move(direction: 1 | -1) {
    const next = await stepper.step(position, mode, direction);
    if (next) selectPosition(next);
  }
  async function publish(stop = false) {
    setSending(true);
    setError(undefined);
    try {
      await (stop ? onStop() : onPresent(passageReference(position)));
    } catch {
      setError("The room could not be updated. Check the reference and connection.");
    } finally {
      setSending(false);
    }
  }
  const numbers = verses.data?.verses ?? [];
  const start = position.start ?? numbers[0];
  const end = position.end ?? start;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <form onSubmit={jump} role="search" className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Input
            label="Jump to reference"
            type="search"
            placeholder="John 3:16-18"
            autoComplete="off"
            enterKeyHint="go"
            value={search}
            maxLength={60}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Button type="submit" variant="secondary" className="h-12" disabled={!search.trim()}>
          Go
        </Button>
      </form>
      <Select
        label="Book"
        value={position.book}
        onChange={(e) => {
          const b = Number(e.target.value);
          selectPosition({ book: b, chapter: 1, ...(mode !== "chapter" ? { start: 1 } : {}) });
        }}
      >
        {BOOKS.map((b, i) => (
          <option key={b.id} value={i}>
            {b.name}
          </option>
        ))}
      </Select>
      <div className="grid grid-cols-2 gap-2">
        <Select
          label="Chapter"
          value={position.chapter}
          onChange={(e) =>
            selectPosition({
              book: position.book,
              chapter: Number(e.target.value),
              ...(mode !== "chapter" ? { start: 1 } : {}),
            })
          }
        >
          {Array.from({ length: book.chapters }, (_, i) => (
            <option key={i} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </Select>
        <Select
          label="Navigation"
          value={mode}
          onChange={(e) => {
            const m = e.target.value as NavigationMode;
            setMode(m);
            setPosition({
              book: position.book,
              chapter: position.chapter,
              ...(m !== "chapter" ? { start: position.start ?? numbers[0] ?? 1 } : {}),
              ...(m === "range" && position.end ? { end: position.end } : {}),
            });
          }}
        >
          <option value="chapter">Whole chapter</option>
          <option value="verse">Single verse</option>
          <option value="range">Verse range</option>
        </Select>
      </div>
      {mode !== "chapter" && (
        <div className="grid grid-cols-2 gap-2">
          <Select
            label="Verse"
            value={numbers.includes(start ?? 0) ? start : ""}
            onChange={(e) =>
              selectPosition({
                book: position.book,
                chapter: position.chapter,
                start: Number(e.target.value),
                ...(mode === "range" ? { end: Number(e.target.value) } : {}),
              })
            }
          >
            <option value="" disabled>
              Choose
            </option>
            {numbers.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Select>
          {mode === "range" && (
            <Select
              label="Through"
              value={numbers.includes(end ?? 0) ? end : ""}
              onChange={(e) => selectPosition({ ...position, start, end: Number(e.target.value) })}
            >
              <option value="" disabled>
                Choose
              </option>
              {numbers
                .filter((n) => n >= (start ?? 1))
                .map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
            </Select>
          )}
        </div>
      )}
      {mode !== "chapter" && verses.isPending && <p role="status">Loading verses…</p>}
      {mode !== "chapter" && verses.isError && (
        <p role="alert">Verse selection is unavailable for this chapter.</p>
      )}
      <p className="font-display text-title" aria-live="polite">
        {passageReference(position)}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="secondary"
          disabled={stepper.busy || !adjacentChapter(position, -1)}
          onClick={() => selectPosition(adjacentChapter(position, -1)!, "chapter")}
        >
          Previous chapter
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={stepper.busy || !adjacentChapter(position, 1)}
          onClick={() => selectPosition(adjacentChapter(position, 1)!, "chapter")}
        >
          Next chapter
        </Button>
        {mode !== "chapter" &&
          ([-1, 1] as const).map((d) => (
            <Button
              key={d}
              size="sm"
              variant="secondary"
              disabled={stepper.busy || !numbers.length}
              onClick={() => void move(d)}
            >
              {d === -1 ? "Previous passage" : "Next passage"}
            </Button>
          ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() => void publish()}
          disabled={sending || (mode !== "chapter" && !numbers.includes(start ?? 0))}
        >
          {sending ? "Updating…" : "Present to everyone"}
        </Button>
        {presenting && (
          <Button variant="secondary" disabled={sending} onClick={() => void publish(true)}>
            Stop presenting
          </Button>
        )}
      </div>
      {(error || stepper.error) && <p role="alert">{error || stepper.error}</p>}
    </div>
  );
}
