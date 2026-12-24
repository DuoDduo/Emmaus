/**
 * Where someone was going when the app asked them to sign in, or the page behind a
 * notification that opened the app. Kept in memory only, and used once.
 */
let waiting: string | null = null;

export function goAfterSignIn(path: string | null) {
  waiting = path;
}

export function takeAfterSignIn(): string | null {
  const path = waiting;
  waiting = null;
  return path;
}
