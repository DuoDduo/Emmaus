/**
 * The 66 books and how many chapters each has, for picking a passage without typing.
 * Only names and counts live here: Scripture text always comes from the church's
 * licensed Bible provider through the API.
 */
export const BOOKS: { name: string; chapters: number }[] = [
  { name: "Genesis", chapters: 50 },
  { name: "Exodus", chapters: 40 },
  { name: "Leviticus", chapters: 27 },
  { name: "Numbers", chapters: 36 },
  { name: "Deuteronomy", chapters: 34 },
  { name: "Joshua", chapters: 24 },
  { name: "Judges", chapters: 21 },
  { name: "Ruth", chapters: 4 },
  { name: "1 Samuel", chapters: 31 },
  { name: "2 Samuel", chapters: 24 },
  { name: "1 Kings", chapters: 22 },
  { name: "2 Kings", chapters: 25 },
  { name: "1 Chronicles", chapters: 29 },
  { name: "2 Chronicles", chapters: 36 },
  { name: "Ezra", chapters: 10 },
  { name: "Nehemiah", chapters: 13 },
  { name: "Esther", chapters: 10 },
  { name: "Job", chapters: 42 },
  { name: "Psalms", chapters: 150 },
  { name: "Proverbs", chapters: 31 },
  { name: "Ecclesiastes", chapters: 12 },
  { name: "Song of Songs", chapters: 8 },
  { name: "Isaiah", chapters: 66 },
  { name: "Jeremiah", chapters: 52 },
  { name: "Lamentations", chapters: 5 },
  { name: "Ezekiel", chapters: 48 },
  { name: "Daniel", chapters: 12 },
  { name: "Hosea", chapters: 14 },
  { name: "Joel", chapters: 3 },
  { name: "Amos", chapters: 9 },
  { name: "Obadiah", chapters: 1 },
  { name: "Jonah", chapters: 4 },
  { name: "Micah", chapters: 7 },
  { name: "Nahum", chapters: 3 },
  { name: "Habakkuk", chapters: 3 },
  { name: "Zephaniah", chapters: 3 },
  { name: "Haggai", chapters: 2 },
  { name: "Zechariah", chapters: 14 },
  { name: "Malachi", chapters: 4 },
  { name: "Matthew", chapters: 28 },
  { name: "Mark", chapters: 16 },
  { name: "Luke", chapters: 24 },
  { name: "John", chapters: 21 },
  { name: "Acts", chapters: 28 },
  { name: "Romans", chapters: 16 },
  { name: "1 Corinthians", chapters: 16 },
  { name: "2 Corinthians", chapters: 13 },
  { name: "Galatians", chapters: 6 },
  { name: "Ephesians", chapters: 6 },
  { name: "Philippians", chapters: 4 },
  { name: "Colossians", chapters: 4 },
  { name: "1 Thessalonians", chapters: 5 },
  { name: "2 Thessalonians", chapters: 3 },
  { name: "1 Timothy", chapters: 6 },
  { name: "2 Timothy", chapters: 4 },
  { name: "Titus", chapters: 3 },
  { name: "Philemon", chapters: 1 },
  { name: "Hebrews", chapters: 13 },
  { name: "James", chapters: 5 },
  { name: "1 Peter", chapters: 5 },
  { name: "2 Peter", chapters: 3 },
  { name: "1 John", chapters: 5 },
  { name: "2 John", chapters: 1 },
  { name: "3 John", chapters: 1 },
  { name: "Jude", chapters: 1 },
  { name: "Revelation", chapters: 22 },
];

/**
 * The whole-chapter reading position for a reference like "John 3" or "Luke 24:13-35",
 * so the previous / next buttons can move a chapter at a time. Null if the book is not
 * recognised (the passage still opens; only the arrows are hidden).
 */
export function chapterOf(reference: string): { book: number; chapter: number } | null {
  const match = reference.trim().match(/^(.+?)\s+(\d+)(?::.*)?$/);
  if (!match) return null;
  const name = match[1]!.toLowerCase();
  const book = BOOKS.findIndex(
    (b) => b.name.toLowerCase() === name || (name === "psalm" && b.name === "Psalms"),
  );
  if (book < 0) return null;
  const chapter = Number(match[2]);
  return chapter >= 1 && chapter <= BOOKS[book]!.chapters ? { book, chapter } : null;
}

/** The chapter before or after, crossing into the next book at the end. */
export function stepChapter(pos: { book: number; chapter: number }, step: 1 | -1): string | null {
  let { book, chapter } = pos;
  chapter += step;
  if (chapter < 1) {
    book -= 1;
    if (book < 0) return null;
    chapter = BOOKS[book]!.chapters;
  } else if (chapter > BOOKS[book]!.chapters) {
    book += 1;
    if (book >= BOOKS.length) return null;
    chapter = 1;
  }
  return `${BOOKS[book]!.name} ${chapter}`;
}
