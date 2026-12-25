"use client";

import { BOOKS, passagePosition, passageReference, type PassagePosition } from "@emmaus/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Button, Input, Select } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { useBibleSource, useChosenTranslation } from "../bible-api";
import { useSharedScripture } from "../shared-scripture";
import { useScriptureStepper } from "../use-scripture-stepper";
import { TranslationSelect } from "./translation-select";

/** Long enough to finish typing "John 3:16" before anything is looked up. */
const TYPING_MS = 400;

/**
 * Leaders choose a passage by typing it or from the lists, and one button shows it to
 * everyone. Until then only they see it. `children` gets the chosen passage to preview.
 */
export function ScriptureNavigation({
  initial,
  children,
}: {
  initial: string | null;
  children: (reference: string) => ReactNode;
}) {
  const scripture = useSharedScripture();
  const { showing, presenting, translation } = scripture;
  const [chosen] = useChosenTranslation();
  const [position, setPosition] = useState<PassagePosition>(
    () => passagePosition(showing ?? initial ?? "") ?? { book: 0, chapter: 1 },
  );
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const { key, get } = useBibleSource();
  const { verses: findVerses } = useScriptureStepper(chosen);
  const book = BOOKS[position.book]!;
  const verses = useQuery({
    queryKey: ["bible-verses", key, chosen, book.id, position.chapter],
    queryFn: () => {
      const params = new URLSearchParams({ book: book.id, chapter: String(position.chapter) });
      if (chosen) params.set("bible", chosen);
      return get<{ verses: number[] }>(`/bible/verses?${params}`);
    },
    staleTime: 3600000,
    retry: false,
  });
  const numbers = verses.data?.verses ?? [];
  const reference = passageReference(position);
  const already =
    presenting && !typed.trim() && showing === reference && (translation ?? "") === chosen;

  // The arrows on the passage, or another leader, moved the room on.
  useEffect(() => {
    const next = passagePosition(showing ?? "");
    if (next) setPosition(next);
  }, [showing]);

  useEffect(() => {
    const next = passagePosition(typed);
    if (!next) return;
    const timer = setTimeout(() => setPosition(next), TYPING_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  function pick(next: PassagePosition) {
    setTyped("");
    setError(undefined);
    setPosition(next);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending || already) return;
    const next = typed.trim() ? passagePosition(typed) : position;
    if (!next) return setError("Type a passage such as John 3:16-18.");
    setSending(true);
    setError(undefined);
    try {
      if (next.start) {
        const known = await findVerses(next.book, next.chapter);
        if (!known.includes(next.start) || (next.end && !known.includes(next.end))) {
          const chapter = passageReference({ book: next.book, chapter: next.chapter });
          setError(`${chapter} ends at verse ${known.at(-1)}.`);
          return;
        }
      }
      await scripture.show(passageReference(next));
      setPosition(next);
      setTyped("");
    } catch {
      setError("The room did not get that. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <form onSubmit={submit} className="flex min-w-0 flex-col gap-3">
        <Input
          label="Find a passage"
          type="search"
          placeholder="John 3:16-18"
          autoComplete="off"
          enterKeyHint="go"
          value={typed}
          maxLength={60}
          onChange={(e) => {
            setTyped(e.target.value);
            setError(undefined);
          }}
        />
        <Select
          label="Book"
          value={position.book}
          onChange={(e) => pick({ book: Number(e.target.value), chapter: 1 })}
        >
          {BOOKS.map((b, i) => (
            <option key={b.id} value={i}>
              {b.name}
            </option>
          ))}
        </Select>
        <div className="grid grid-cols-3 gap-2">
          <Select
            label="Chapter"
            value={position.chapter}
            onChange={(e) => pick({ book: position.book, chapter: Number(e.target.value) })}
          >
            {Array.from({ length: book.chapters }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </Select>
          <Select
            label="From verse"
            value={position.start ?? ""}
            disabled={!numbers.length}
            onChange={(e) => {
              const start = Number(e.target.value) || undefined;
              pick({ book: position.book, chapter: position.chapter, ...(start && { start }) });
            }}
          >
            <option value="">All</option>
            {numbers.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Select>
          <Select
            label="To verse"
            value={position.start ? (position.end ?? position.start) : ""}
            disabled={!position.start || !numbers.length}
            onChange={(e) => {
              const { book: b, chapter, start } = position;
              const end = Number(e.target.value);
              pick({ book: b, chapter, start, ...(end !== start && { end }) });
            }}
          >
            {!position.start && <option value="">All</option>}
            {numbers
              .filter((n) => n >= (position.start ?? 1))
              .map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
          </Select>
        </div>
        <Button type="submit" disabled={sending || already}>
          {sending ? "Showing…" : already ? "Everyone sees this" : "Show everyone"}
        </Button>
        {error && <ErrorText>{error}</ErrorText>}
        <TranslationSelect />
      </form>
      {children(reference)}
    </>
  );
}
