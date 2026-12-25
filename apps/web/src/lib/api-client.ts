import type { ApiErrorBody } from "@emmaus/shared";
import { publicEnv } from "./env";
import { supabase } from "./supabase";

/** Thrown when the API answers with an error status. `message` is safe to show. */
export class ApiError extends Error {
  constructor(
    /** HTTP status; 0 when the server could not be reached at all. */
    readonly status: number,
    message: string,
    /** A short machine-readable reason from the API, e.g. "two_step_required". */
    readonly code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/**
 * Calls the Emmaus API with the member's sign-in token and returns the JSON body.
 * Feature hooks (features/<name>/api.ts) are the only callers.
 */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();

  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (data.session) headers.set("Authorization", `Bearer ${data.session.access_token}`);

  let response: Response;
  try {
    response = await fetch(`${publicEnv.apiUrl}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, "Could not reach Emmaus. Check your internet connection.");
  }
  if (response.status === 204) return undefined as T;

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (body as ApiErrorBody | null)?.error;
    // The sign-in this device holds was ended (signed out elsewhere, or expired): drop it
    // so the page shows the person as signed out and offers sign-in, not endless loading.
    // A refresh that still works means the token only just expired, so it stays.
    if (response.status === 401 && error?.code === "signed_out" && data.session) {
      const refreshed = await supabase.auth.refreshSession();
      if (refreshed.error || !refreshed.data.session) {
        await supabase.auth.signOut({ scope: "local" });
      }
    }
    throw new ApiError(response.status, error?.message ?? "Something went wrong", error?.code);
  }
  return body as T;
}

/** Shorthand for a JSON POST. */
export const post = <T>(path: string, payload?: unknown) =>
  api<T>(path, { method: "POST", body: payload ? JSON.stringify(payload) : undefined });

/** Shorthand for a JSON PATCH. */
export const patch = <T>(path: string, payload: unknown) =>
  api<T>(path, { method: "PATCH", body: JSON.stringify(payload) });

/** Shorthand for a JSON PUT (replaces the whole resource). */
export const put = <T>(path: string, payload: unknown) =>
  api<T>(path, { method: "PUT", body: JSON.stringify(payload) });

/** Shorthand for a DELETE. */
export const del = (path: string) => api<void>(path, { method: "DELETE" });
