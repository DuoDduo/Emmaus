import { adjacentChapter, passagePosition, passageReference } from "@emmaus/shared";

export { BOOKS } from "@emmaus/shared";

/** The chapter position used by the personal Bible reader. */
export function chapterOf(reference: string) {
  const position = passagePosition(reference);
  return position ? { book: position.book, chapter: position.chapter } : null;
}

export function stepChapter(pos: { book: number; chapter: number }, step: 1 | -1) {
  const next = adjacentChapter(pos, step);
  return next ? passageReference(next) : null;
}
