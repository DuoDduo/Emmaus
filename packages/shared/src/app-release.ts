/** What the newest phone app says about itself: apps/mobile/release.json, attached to each
 * GitHub release beside the app. */
export interface AppRelease {
  version: string;
  notes: string[];
}

const VERSION = /^\d{1,5}\.\d{1,5}\.\d{1,5}$/;

/** The note as it came from the internet, or null if it is not one we understand. */
export function readAppRelease(value: unknown): AppRelease | null {
  if (typeof value !== "object" || value === null) return null;
  const { version, notes } = value as { version?: unknown; notes?: unknown };
  if (typeof version !== "string" || !VERSION.test(version)) return null;
  const words: unknown[] = Array.isArray(notes) ? notes : [];
  return {
    version,
    notes: words
      .filter((note): note is string => typeof note === "string" && note.trim() !== "")
      .slice(0, 5)
      .map((note) => note.trim().slice(0, 200)),
  };
}

/** Whether `latest` came after `installed`. Numbers, not letters: 0.10.0 follows 0.9.0. */
export function isNewerVersion(latest: string, installed: string): boolean {
  if (!VERSION.test(latest) || !VERSION.test(installed)) return false;
  const a = latest.split(".").map(Number);
  const b = installed.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! > b[i]!;
  return false;
}
