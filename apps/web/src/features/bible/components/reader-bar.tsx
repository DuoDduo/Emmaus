"use client";

import { BOOKS, passagePosition, passageReference, type PassagePosition } from "@emmaus/shared";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button, Input, Select } from "@/components/ui";
import { useBibleSource } from "@/features/room/bible-api";
import { TranslationSelect } from "@/features/room/components/translation-select";
import { cn } from "@/lib/cn";

/** The verse numbers of a chapter in this translation. */
function useVerses(position: PassagePosition | null, translation: string) {
  const { key, get } = useBibleSource();
  const book = position ? BOOKS[position.book]!.id : "";
  return useQuery({
    queryKey: ["bible-verses", key, translation, book, position?.chapter],
    queryFn: () => {
      const params = new URLSearchParams({ book, chapter: String(position!.chapter) });
      if (translation) params.set("bible", translation);
      return get<{ verses: number[] }>(`/bible/verses?${params}`);
    },
    enabled: position !== null,
    staleTime: 3_600_000,
    retry: false,
  });
}

/**
 * How to get anywhere in the Bible, always at the top of the reader: type a reference, or
 * choose a book, chapter and verse, or change the translation.
 */
export function ReaderBar({
  reference,
  translation,
  onOpen,
}: {
  reference: string;
  translation: string;
  onOpen: (reference: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const position = passagePosition(reference);
  const verses = useVerses(position, translation);

  function jump(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim()) return;
    onOpen(draft.trim());
    setDraft("");
  }

  return (
    <div
      className={cn(
        // On phones only the jump box stays in view, so the words keep the screen.
        "contents bg-bg",
        "lg:sticky lg:top-16 lg:z-10 lg:flex lg:items-end lg:gap-4",
        "lg:border-b lg:border-line lg:py-4",
      )}
    >
      <form
        onSubmit={jump}
        role="search"
        className={cn(
          "sticky top-16 z-10 -mx-5 flex items-end gap-2 border-b border-line bg-bg px-5 py-3",
          "sm:-mx-8 sm:px-8",
          "lg:static lg:mx-0 lg:w-80 lg:shrink-0 lg:border-0 lg:p-0",
        )}
      >
        <div className="min-w-0 flex-1">
          <Input
            label="Jump to reference"
            type="search"
            placeholder="John 3:16 or Psalm 23"
            maxLength={60}
            autoComplete="off"
            enterKeyHint="go"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
        </div>
        <Button type="submit" className="h-12" aria-label="Go to this reference">
          <ArrowRight size={18} aria-hidden />
        </Button>
      </form>
      <div
        className={cn(
          "grid min-w-0 flex-1 grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2",
          "lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,1.6fr)]",
        )}
      >
        <Select
          label="Book"
          value={position?.book ?? ""}
          onChange={(event) =>
            onOpen(passageReference({ book: Number(event.target.value), chapter: 1 }))
          }
        >
          {!position && <option value="">Choose</option>}
          <optgroup label="Old Testament">
            {BOOKS.slice(0, 39).map((book, i) => (
              <option key={book.id} value={i}>
                {book.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="New Testament">
            {BOOKS.slice(39).map((book, i) => (
              <option key={book.id} value={i + 39}>
                {book.name}
              </option>
            ))}
          </optgroup>
        </Select>
        <Select
          label="Chapter"
          disabled={!position}
          value={position?.chapter ?? ""}
          onChange={(event) =>
            onOpen(passageReference({ book: position!.book, chapter: Number(event.target.value) }))
          }
        >
          {!position && <option value="" />}
          {Array.from({ length: position ? BOOKS[position.book]!.chapters : 0 }, (_, i) => (
            <option key={i} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </Select>
        <Select
          label="Verse"
          disabled={!verses.data?.verses.length}
          value={position?.end ? "range" : (position?.start ?? "")}
          onChange={(event) =>
            onOpen(
              passageReference({
                book: position!.book,
                chapter: position!.chapter,
                start: Number(event.target.value) || undefined,
              }),
            )
          }
        >
          <option value="">All</option>
          {position?.end && (
            <option value="range" disabled>
              {position.start}-{position.end}
            </option>
          )}
          {verses.data?.verses.map((verse) => (
            <option key={verse} value={verse}>
              {verse}
            </option>
          ))}
        </Select>
        <div className="col-span-3 lg:col-span-1">
          <TranslationSelect />
        </div>
      </div>
    </div>
  );
}
