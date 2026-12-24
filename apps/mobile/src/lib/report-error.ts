import { withoutLinkKey } from "@emmaus/shared";
import { Platform } from "react-native";
import { env } from "./env";

const sent = new Set<string>();
const MAX_PER_OPENING = 10;

/**
 * Sends a crash to the staff console's error log, as the website does
 * (apps/web/src/lib/report-error.ts). Each distinct error goes once per opening of the app,
 * without who the person is, and a failure here is ignored.
 */
export function reportError(error: unknown, path?: string): void {
  try {
    const err = error instanceof Error ? error : new Error(String(error));
    const key = `${err.name}:${err.message}`;
    if (sent.has(key) || sent.size >= MAX_PER_OPENING) return;
    sent.add(key);
    void fetch(`${env.apiUrl}/public/errors`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: err.name.slice(0, 120) || "Error",
        message: (err.message || "Unknown error").slice(0, 500),
        location: `app (${Platform.OS}) ${path ? withoutLinkKey(path) : ""}`.trim().slice(0, 300),
        detail: (err.stack ?? "").slice(0, 4000),
      }),
    }).catch(() => undefined);
  } catch {
    // Reporting must never cause an error of its own.
  }
}
