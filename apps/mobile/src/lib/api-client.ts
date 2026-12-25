import type { ApiErrorBody } from "@emmaus/shared";
import { env } from "./env";
import { supabase } from "./supabase";

/** Thrown when the API answers with an error, or cannot be reached. `message` is safe to
 * show. Mirrors apps/web/src/lib/api-client.ts. */
export class ApiError extends Error {
  constructor(
    /** HTTP status; 0 when the phone could not reach the server at all. */
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Phones wait for a silent server for ever; people should be told and can try again. */
const TIMEOUT_MS = 30_000;

/** Calls the Emmaus API with the member's sign-in token and returns the JSON body. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();

  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (data.session) headers.set("Authorization", `Bearer ${data.session.access_token}`);

  let response: Response;
  let body: unknown = null;
  const patience = new AbortController();
  const timer = setTimeout(() => patience.abort(), TIMEOUT_MS);
  try {
    response = await fetch(`${env.apiUrl}${path}`, { ...init, headers, signal: patience.signal });
    if (response.status === 204) return undefined as T;
    body = await response.json().catch(() => null);
    if (patience.signal.aborted) throw new Error("Timed out");
  } catch {
    throw new ApiError(0, "Could not reach Emmaus. Check your internet connection.");
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) {
    const error = (body as ApiErrorBody | null)?.error;
    // This device's sign-in was ended (signed out elsewhere, or expired): try a refresh,
    // and if that fails drop it so the app shows the sign-in screen.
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

/** Calls the API to change something, sending `body` as JSON when there is one. */
export function send<T = void>(
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<T> {
  return api<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });
}

/** A friendly message for any error a query or mutation throws. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong";
}
