"use client";

import {
  JOIN_AGAIN_MS,
  type CreateReminderInput,
  type CreateSessionInput,
  type JoinResult,
  type Registrant,
  type RegistrationStatus,
  type Reminder,
  type Session,
  type SessionLinkAccepted,
  type SessionLinkPreview,
  type SessionShareLink,
  type UpdateSessionInput,
} from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { meKey } from "@/features/auth/api";
import { useChurch } from "@/features/church/church-context";
import { api, del, patch, post } from "@/lib/api-client";

/** Query keys in one place, so caches are easy to find and refresh. Scoped by church. */
export const sessionKeys = {
  all: (slug: string) => ["sessions", slug] as const,
  detail: (slug: string, id: string) => ["sessions", slug, id] as const,
  join: (slug: string, id: string) => ["room-token", slug, id] as const,
};

export const reminderKeys = { mine: (slug: string) => ["reminders", slug] as const };

/** How often open schedule pages look again, so a session that goes live shows as Live
 * without anyone reloading (and another leader sees it has already started). */
const LIVE_CHECK_MS = 30_000;

/** This church's upcoming and live sessions, soonest first. */
export function useSessions() {
  const church = useChurch();
  return useQuery({
    queryKey: sessionKeys.all(church.slug),
    queryFn: () => api<Session[]>(church.api("/sessions")),
    refetchInterval: LIVE_CHECK_MS,
  });
}

export function useSession(id: string) {
  const church = useChurch();
  return useQuery({
    queryKey: sessionKeys.detail(church.slug, id),
    queryFn: () => api<Session>(church.api(`/sessions/${id}`)),
    refetchInterval: (query) =>
      query.state.data?.status === "scheduled" || query.state.data?.status === "live"
        ? LIVE_CHECK_MS
        : false,
  });
}

/**
 * Asks the API for a room token. Before a leader starts the session, or while one has not
 * admitted the person yet, the answer is "waiting" and it is asked again. Errors (e.g. "session
 * ended", "not let in") are shown at once, never retried.
 */
export function useJoinToken(id: string) {
  const church = useChurch();
  return useQuery({
    queryKey: sessionKeys.join(church.slug, id),
    queryFn: () => post<JoinResult>(church.api(`/sessions/${id}/join`)),
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchInterval: (query) =>
      query.state.data?.status === "waiting" &&
      JOIN_AGAIN_MS[query.state.data.reason ?? "approval"],
  });
}

/** Leaders: put a new session on the schedule. */
export function useCreateSession() {
  const church = useChurch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateSessionInput) => post<Session>(church.api("/sessions"), input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: sessionKeys.all(church.slug) }),
  });
}

/** Leaders: change a session. Moving it moves members' reminders on the server. */
export function useUpdateSession(id: string) {
  const church = useChurch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateSessionInput) =>
      patch<Session>(church.api(`/sessions/${id}`), input),
    onSuccess: (session) => {
      queryClient.setQueryData(sessionKeys.detail(church.slug, id), session);
      queryClient.invalidateQueries({ queryKey: sessionKeys.all(church.slug) });
    },
  });
}

/** Leaders: take a session that has not started off the schedule. */
export function useCancelSession(id: string) {
  const church = useChurch();
  const queryClient = useQueryClient();
  return useMutation({
    /** following: also cancel the later sessions of a weekly series. */
    mutationFn: (following?: boolean) =>
      post<void>(church.api(`/sessions/${id}/cancel${following ? "?following=true" : ""}`)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: sessionKeys.all(church.slug) }),
  });
}

/** Leaders: end a live session. */
export function useEndSession(id: string) {
  const church = useChurch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => post<void>(church.api(`/sessions/${id}/end`)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: sessionKeys.all(church.slug) }),
  });
}

/** Leaders: mark a session done, before it starts or while it is live. It leaves the
 * schedule. */
export function useCompleteSession(id: string) {
  const church = useChurch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => post<void>(church.api(`/sessions/${id}/complete`)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: sessionKeys.detail(church.slug, id) });
      void queryClient.invalidateQueries({ queryKey: sessionKeys.all(church.slug) });
    },
  });
}

/** Leaders: delete a session for good. */
export function useDeleteSession(id: string) {
  const church = useChurch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => del(church.api(`/sessions/${id}`)),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: sessionKeys.detail(church.slug, id) });
      void queryClient.invalidateQueries({ queryKey: sessionKeys.all(church.slug) });
    },
  });
}

/** Leaders: the session's share link. Fetched when asked for, then kept. */
export function useShareLink(id: string) {
  const church = useChurch();
  const queryClient = useQueryClient();
  const queryKey = ["share-link", church.slug, id];
  return () =>
    queryClient.fetchQuery({
      queryKey,
      queryFn: () => api<SessionShareLink>(church.api(`/sessions/${id}/share-link`)),
      staleTime: Infinity,
    });
}

/** What a share link points to. Works signed out. */
export function useSessionLinkPreview(token: string) {
  return useQuery({
    queryKey: ["session-link", token],
    queryFn: () => api<SessionLinkPreview>(`/public/session-links/${encodeURIComponent(token)}`),
    retry: false,
  });
}

/** Say you are coming from a share link; joins the church first if needed. */
export function useAcceptSessionLink(token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      post<SessionLinkAccepted>(`/session-links/${encodeURIComponent(token)}/accept`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: meKey }),
  });
}

/** The member's own reminders in this church that have not been sent yet. */
export function useMyReminders() {
  const church = useChurch();
  return useQuery({
    queryKey: reminderKeys.mine(church.slug),
    queryFn: () => api<Reminder[]>(church.api("/reminders")),
  });
}

export function useCreateReminder() {
  const church = useChurch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateReminderInput) => post<Reminder>(church.api("/reminders"), input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: reminderKeys.mine(church.slug) }),
  });
}

export function useDeleteReminder() {
  const church = useChurch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reminderId: string) => del(church.api(`/reminders/${reminderId}`)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: reminderKeys.mine(church.slug) }),
  });
}

/** Places taken and whether you have one. */
export function useRegistration(sessionId: string) {
  const church = useChurch();
  return useQuery({
    queryKey: ["registration", church.slug, sessionId],
    queryFn: () => api<RegistrationStatus>(church.api(`/sessions/${sessionId}/registration`)),
  });
}

/** Say you are coming (true) or take it back (false). */
export function useSetRegistration(sessionId: string) {
  const church = useChurch();
  const queryClient = useQueryClient();
  const path = church.api(`/sessions/${sessionId}/registration`);
  return useMutation({
    mutationFn: (coming: boolean) =>
      api<RegistrationStatus>(path, { method: coming ? "PUT" : "DELETE" }),
    onSuccess: (status) => {
      queryClient.setQueryData(["registration", church.slug, sessionId], status);
      void queryClient.invalidateQueries({ queryKey: ["registrants", church.slug, sessionId] });
    },
  });
}

/** Leaders: who is coming. */
export function useRegistrants(sessionId: string) {
  const church = useChurch();
  return useQuery({
    queryKey: ["registrants", church.slug, sessionId],
    queryFn: () => api<Registrant[]>(church.api(`/sessions/${sessionId}/registrations`)),
  });
}
