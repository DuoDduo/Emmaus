/** Display helpers. They use the reader's own locale and time zone. */

const sessionTime = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

/** "Tue 22 Dec, 19:00" (shape depends on the reader's locale). */
export function formatSessionTime(iso: string): string {
  return sessionTime.format(new Date(iso));
}

/** "1 h 4 min", or "12 min". */
export function formatDuration(totalSeconds: number | null): string {
  if (totalSeconds === null) return "";
  const minutes = Math.round(totalSeconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}


const calendarDate = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** "17 Dec 2026" (shape depends on the reader's locale). */
export function formatDate(iso: string): string {
  return calendarDate.format(new Date(iso));
}
