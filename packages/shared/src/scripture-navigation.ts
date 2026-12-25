import { BOOKS } from "./bible-books";

export type PassagePosition = {
  book: number;
  chapter: number;
  start?: number;
  end?: number;
};
export type NavigationMode = "chapter" | "verse" | "range";

/** Separate explicit bracketed verse numbers without changing unnumbered provider text. */
export function scriptureLines(text: string): { number?: string; text: string }[] {
  const parts = text.split(/\[(\d{1,3})\]/);
  const lines: { number?: string; text: string }[] = [];
  if (parts[0]?.trim()) lines.push({ text: parts[0].trim() });
  for (let i = 1; i + 1 < parts.length; i += 2) {
    lines.push({ number: parts[i], text: parts[i + 1]!.trim() });
  }
  return lines;
}

const key = (name: string) => name.toLowerCase().replace(/[.\s]/g, "");

/** Parse the same book names and aliases accepted by the Bible API. */
export function passagePosition(reference: string): PassagePosition | null {
  const match = reference
    .trim()
    .match(/^(.+?)\s*(\d{1,3})(?::(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?)?$/);
  if (!match) return null;
  const name = key(match[1]!);
  const book = BOOKS.findIndex((b) => [b.name, ...b.aliases].some((n) => key(n) === name));
  const chapter = Number(match[2]);
  const start = match[3] ? Number(match[3]) : undefined;
  const end = match[4] ? Number(match[4]) : undefined;
  if (
    book < 0 ||
    chapter < 1 ||
    chapter > BOOKS[book]!.chapters ||
    (start !== undefined && start < 1) ||
    (end !== undefined && end < start!)
  )
    return null;
  return { book, chapter, start, end };
}

export function passageReference(p: PassagePosition): string {
  return (
    `${BOOKS[p.book]!.name} ${p.chapter}` +
    (p.start === undefined ? "" : `:${p.start}${p.end && p.end !== p.start ? `-${p.end}` : ""}`)
  );
}

export function adjacentChapter(p: PassagePosition, direction: 1 | -1): PassagePosition | null {
  let book = p.book;
  let chapter = p.chapter + direction;
  if (chapter < 1) {
    if (book === 0) return null;
    book--;
    chapter = BOOKS[book]!.chapters;
  } else if (chapter > BOOKS[book]!.chapters) {
    if (book === BOOKS.length - 1) return null;
    book++;
    chapter = 1;
  }
  return { book, chapter };
}

/** Step through the selected translation's actual verse numbers. Ranges stay within a chapter. */
export async function stepPassage(
  p: PassagePosition,
  mode: NavigationMode,
  direction: 1 | -1,
  verses: (book: number, chapter: number) => Promise<number[]>,
): Promise<PassagePosition | null> {
  if (mode === "chapter") return adjacentChapter(p, direction);
  const numbers = await verses(p.book, p.chapter);
  const start = p.start === undefined ? 0 : numbers.indexOf(p.start);
  const end = p.end === undefined ? start : numbers.indexOf(p.end);
  if (start < 0 || end < start || !numbers.length)
    throw new Error("Verse navigation is unavailable for this passage.");
  const length = mode === "range" ? end - start + 1 : 1;
  const next = direction === 1 ? end + 1 : start - length;
  if (next >= 0 && next + length <= numbers.length) {
    return {
      book: p.book,
      chapter: p.chapter,
      start: numbers[next]!,
      end: length > 1 ? numbers[next + length - 1] : undefined,
    };
  }
  const chapter = adjacentChapter(p, direction);
  if (!chapter) return null;
  const other = await verses(chapter.book, chapter.chapter);
  if (!other.length) throw new Error("Verse navigation is unavailable for this chapter.");
  const count = Math.min(length, other.length);
  const offset = direction === 1 ? 0 : other.length - count;
  return {
    ...chapter,
    start: other[offset]!,
    end: count > 1 ? other[offset + count - 1] : undefined,
  };
}
