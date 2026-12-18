"use client";

import type { PlaybackLink, Recording } from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, post } from "@/lib/api-client";

export const recordingKeys = {
  all: ["recordings"] as const,
  forSession: (sessionId: string) => ["recordings", "session", sessionId] as const,
};

/** The recordings library, newest first. */
export function useRecordings() {
  return useQuery({
    queryKey: recordingKeys.all,
    queryFn: () => api<Recording[]>("/recordings"),
  });
}

/** Recordings of one session. Leaders also see ones still running or processing. */
export function useSessionRecordings(sessionId: string, enabled = true) {
  return useQuery({
    queryKey: recordingKeys.forSession(sessionId),
    queryFn: () => api<Recording[]>(`/recordings?sessionId=${sessionId}`),
    enabled,
  });
}

/**
 * A private playback link, fetched only when the member presses Watch.
 * Links last an hour, so it is refreshed after 50 minutes.
 */
export function usePlaybackLink(recordingId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["playback", recordingId],
    queryFn: () => api<PlaybackLink>(`/recordings/${recordingId}/playback`),
    enabled,
    staleTime: 50 * 60 * 1000,
  });
}

/** Leaders: start recording a live session. */
export function useStartRecording() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => post<Recording>("/recordings", { sessionId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recordingKeys.all }),
  });
}

export function useStopRecording() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (recordingId: string) => post<void>(`/recordings/${recordingId}/stop`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recordingKeys.all }),
  });
}
