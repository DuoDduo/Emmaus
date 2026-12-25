/** Where this person was reading, kept on this device so the reader opens there again. */
const KEY = "emmaus.bibleReference";

/** The road to Emmaus: where a new reader opens. */
export const FIRST_PASSAGE = "Luke 24:13-35";

export function readLastPassage(): string {
  try {
    return window.localStorage.getItem(KEY)?.slice(0, 60) || FIRST_PASSAGE;
  } catch {
    return FIRST_PASSAGE;
  }
}

export function saveLastPassage(reference: string) {
  try {
    window.localStorage.setItem(KEY, reference);
  } catch {
    // Private browsing: the reader simply opens at the first passage next time.
  }
}
