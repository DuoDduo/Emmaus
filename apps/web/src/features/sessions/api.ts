"use client";

import type {
  CreateReminderInput,
  CreateSessionInput,
  JoinToken,
  Reminder,
  Session,
} from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, del, post } from "@/lib/api-client";

/** Query keys in one place, so caches are easy to find and refresh. */
export const sessionKeys = {
  all: ["sessions"] as const,
  detail: (id: string) => ["sessions", id] as const,
  join: (id: string) => ["room-token", id] as const,
};

export const reminderKeys = { mine: ["reminders"] as const };

/** Upcoming and live sessions, soonest first. */
export function useSessions() {
  return useQuery({
    queryKey: sessionKeys.all,
    queryFn: () => api<Session[]>("/sessions"),
  });
}

export function useSession(id: string) {
  return useQuery({
    queryKey: sessionKeys.detail(id),
    queryFn: () => api<Session>(`/sessions/${id}`),
  });
}

/**
 * Asks the API for a room token. Fetched once per visit to the room and never
 * retried automatically, so an error (e.g. "session ended") is shown at once.
 */
export function useJoinToken(id: string) {
  return useQuery({
    queryKey: sessionKeys.join(id),
    queryFn: () => post<JoinToken>(`/sessions/${id}/join`),
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
}

/** Leaders: put a new session on the schedule. */
export function useCreateSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateSessionInput) => post<Session>("/sessions", input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: sessionKeys.all }),
  });
}

/** Leaders: take a session that has not started off the schedule. */
export function useCancelSession(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => post<void>(`/sessions/${id}/cancel`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: sessionKeys.all }),
  });
}

/** The member's own reminders that have not been sent yet. */
export function useMyReminders() {
  return useQuery({
    queryKey: reminderKeys.mine,
    queryFn: () => api<Reminder[]>("/reminders"),
  });
}

export function useCreateReminder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateReminderInput) => post<Reminder>("/reminders", input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: reminderKeys.mine }),
  });
}

export function useDeleteReminder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reminderId: string) => del(`/reminders/${reminderId}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: reminderKeys.mine }),
  });
}
