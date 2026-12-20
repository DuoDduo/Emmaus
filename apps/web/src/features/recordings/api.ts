"use client";

import type { PlaybackLink, Recording } from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useChurch } from "@/features/church/church-context";
import { api, post } from "@/lib/api-client";

export const recordingKeys = {
  all: (slug: string) => ["recordings", slug] as const,
  forSession: (slug: string, sessionId: string) =>
    ["recordings", slug, "session", sessionId] as const,
};

/** This church's recordings library, newest first. */
export function useRecordings() {
  const church = useChurch();
  return useQuery({
    queryKey: recordingKeys.all(church.slug),
    queryFn: () => api<Recording[]>(church.api("/recordings")),
  });
}

/** Recordings of one session. Leaders also see ones still running or processing. */
export function useSessionRecordings(sessionId: string, enabled = true) {
  const church = useChurch();
  return useQuery({
    queryKey: recordingKeys.forSession(church.slug, sessionId),
    queryFn: () => api<Recording[]>(church.api(`/recordings?sessionId=${sessionId}`)),
    enabled,
  });
}

/**
 * A private playback link, fetched only when the member presses Watch.
 * Links last an hour, so it is refreshed after 50 minutes.
 */
export function usePlaybackLink(recordingId: string, enabled: boolean) {
  const church = useChurch();
  return useQuery({
    queryKey: ["playback", church.slug, recordingId],
    queryFn: () => api<PlaybackLink>(church.api(`/recordings/${recordingId}/playback`)),
    enabled,
    staleTime: 50 * 60 * 1000,
  });
}

/** Leaders: start recording a live session. */
export function useStartRecording() {
  const church = useChurch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => post<Recording>(church.api("/recordings"), { sessionId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recordingKeys.all(church.slug) }),
  });
}

export function useStopRecording() {
  const church = useChurch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (recordingId: string) => post<void>(church.api(`/recordings/${recordingId}/stop`)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recordingKeys.all(church.slug) }),
  });
}
