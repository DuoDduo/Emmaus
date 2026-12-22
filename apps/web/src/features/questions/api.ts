"use client";

import type { StudyQuestion, StudyQuestionStatus } from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useChurch } from "@/features/church/church-context";
import { api, del, patch, post, put } from "@/lib/api-client";
import { ROOM_FALLBACK_POLL_MS } from "@/features/room/room-options";

export const questionKeys = {
  forSession: (slug: string, sessionId: string) => ["study-questions", slug, sessionId] as const,
};

function usePaths(sessionId: string) {
  const church = useChurch();
  const queryClient = useQueryClient();
  const key = questionKeys.forSession(church.slug, sessionId);
  return {
    key,
    path: (rest = "") => church.api(`/sessions/${sessionId}/questions${rest}`),
    refresh: () => queryClient.invalidateQueries({ queryKey: key }),
  };
}

/** The session's question box, newest votes counted. */
export function useStudyQuestions(sessionId: string) {
  const { key, path } = usePaths(sessionId);
  return useQuery({
    queryKey: key,
    queryFn: () => api<StudyQuestion[]>(path()),
    refetchInterval: ROOM_FALLBACK_POLL_MS,
  });
}

export function useAskQuestion(sessionId: string) {
  const { path, refresh } = usePaths(sessionId);
  return useMutation({
    mutationFn: (input: { body: string; anonymous: boolean }) =>
      post<StudyQuestion>(path(), input),
    onSuccess: refresh,
  });
}

export function useVoteQuestion(sessionId: string) {
  const { path, refresh } = usePaths(sessionId);
  return useMutation({
    mutationFn: ({ id, voted }: { id: string; voted: boolean }) =>
      put<StudyQuestion>(path(`/${id}/vote`), { voted }),
    onSuccess: refresh,
  });
}

/** Leaders: answered, hidden, or open again. */
export function useSetQuestionStatus(sessionId: string) {
  const { path, refresh } = usePaths(sessionId);
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: StudyQuestionStatus }) =>
      patch<StudyQuestion>(path(`/${id}`), { status }),
    onSuccess: refresh,
  });
}

export function useRemoveQuestion(sessionId: string) {
  const { path, refresh } = usePaths(sessionId);
  return useMutation({
    mutationFn: (id: string) => del(path(`/${id}`)),
    onSuccess: refresh,
  });
}
