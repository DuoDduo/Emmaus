import type { RegistrationStatus, Session, SessionKind } from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { churchApi } from "@/features/church/api";
import { api } from "@/lib/api-client";

/** How often an open schedule looks again, so a session that goes live shows as Live
 * without pulling to refresh. Same as the website. */
const LIVE_CHECK_MS = 30_000;

/** A church's upcoming and live sessions, soonest first (GET /orgs/{slug}/sessions). */
export function useSessions(slug: string) {
  return useQuery({
    queryKey: ["sessions", slug],
    queryFn: () => api<Session[]>(churchApi(slug, "/sessions")),
    refetchInterval: LIVE_CHECK_MS,
  });
}

/** One session (GET /orgs/{slug}/sessions/{id}). */
export function useSession(slug: string, id: string) {
  return useQuery({
    queryKey: ["sessions", slug, id],
    queryFn: () => api<Session>(churchApi(slug, `/sessions/${encodeURIComponent(id)}`)),
    retry: false,
    refetchInterval: (query) =>
      query.state.data?.status === "scheduled" || query.state.data?.status === "live"
        ? LIVE_CHECK_MS
        : false,
  });
}

const registrationKey = (slug: string, id: string) => ["registration", slug, id] as const;

/** Places taken and whether you have one. */
export function useRegistration(slug: string, id: string) {
  return useQuery({
    queryKey: registrationKey(slug, id),
    queryFn: () =>
      api<RegistrationStatus>(churchApi(slug, `/sessions/${encodeURIComponent(id)}/registration`)),
  });
}

/** Say you are coming (true) or take it back (false). */
export function useSetRegistration(slug: string, id: string) {
  const queryClient = useQueryClient();
  const path = churchApi(slug, `/sessions/${encodeURIComponent(id)}/registration`);
  return useMutation({
    mutationFn: (coming: boolean) =>
      api<RegistrationStatus>(path, { method: coming ? "PUT" : "DELETE" }),
    onSuccess: (status) => queryClient.setQueryData(registrationKey(slug, id), status),
  });
}

/** How each kind of session is named on screen. Same words as the website. */
export const KIND_LABELS: Record<SessionKind, string> = {
  study: "Video study",
  voice: "Voice room",
  livestream: "Livestream",
};

/** "Sun 4 Jan, 18:30" in the phone's own language and time zone. */
export function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** "18:30" in the phone's own language and time zone. */
export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
