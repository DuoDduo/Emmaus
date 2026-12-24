import { withoutLinkKey } from "@emmaus/shared";
import { publicEnv } from "./env";

const sent = new Set<string>();
const MAX_PER_PAGE = 10;

/**
 * Sends an error from this browser to the staff console's error log. Each distinct error
 * goes once per page load, at most ten in all, and a failure here is ignored, so this can
 * never cause an error of its own.
 */
export function reportError(error: unknown, where?: string): void {
  try {
    const err = error instanceof Error ? error : new Error(String(error));
    const key = `${err.name}:${err.message}`;
    if (sent.has(key) || sent.size >= MAX_PER_PAGE) return;
    sent.add(key);
    const body = {
      kind: err.name.slice(0, 120) || "Error",
      message: (err.message || String(error)).slice(0, 500),
      location: withoutLinkKey(where ?? window.location.pathname).slice(0, 300),
      detail: (err.stack ?? "").slice(0, 4000),
    };
    void fetch(`${publicEnv.apiUrl}/public/errors`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Reporting must never break the page.
  }
}
