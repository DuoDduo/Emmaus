"use client";

import type {
  CreateQuizInput,
  LeaderboardEntry,
  PublicQuestion,
  QuizDetail,
  QuizSummary,
} from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useChurch } from "@/features/church/church-context";
import { api, post } from "@/lib/api-client";

export const quizKeys = {
  all: (slug: string) => ["quizzes", slug] as const,
  forSession: (slug: string, sessionId: string) =>
    ["quizzes", slug, "session", sessionId] as const,
  results: (slug: string, quizId: string) => ["quizzes", slug, quizId, "results"] as const,
};

interface AnswerInput {
  questionId: string;
  choiceIndex: number;
}

/** Sends the member's answer. The API times and scores it. */
export function useSubmitAnswer() {
  const church = useChurch();
  return useMutation({
    mutationFn: ({ questionId, choiceIndex }: AnswerInput) =>
      post<{ accepted: boolean }>(church.api(`/quizzes/questions/${questionId}/answers`), {
        choiceIndex,
      }),
  });
}

/** The top 10 for a finished quiz. */
export function useLeaderboard(quizId: string) {
  const church = useChurch();
  return useQuery({
    queryKey: quizKeys.results(church.slug, quizId),
    queryFn: () => api<LeaderboardEntry[]>(church.api(`/quizzes/${quizId}/results`)),
  });
}

/** Leaders: every quiz for a session, with questions and answers. */
export function useSessionQuizzes(sessionId: string) {
  const church = useChurch();
  return useQuery({
    queryKey: quizKeys.forSession(church.slug, sessionId),
    queryFn: () => api<QuizDetail[]>(church.api(`/quizzes?sessionId=${sessionId}`)),
  });
}

export function useCreateQuiz() {
  const church = useChurch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateQuizInput) => post<QuizSummary>(church.api("/quizzes"), input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: quizKeys.all(church.slug) }),
  });
}

/** Leaders: start the clock on a question. The caller then sends it to the room. */
export function useOpenQuestion(sessionId: string) {
  const church = useChurch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (questionId: string) =>
      post<PublicQuestion>(church.api(`/quizzes/questions/${questionId}/open`)),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: quizKeys.forSession(church.slug, sessionId) }),
  });
}

/** Leaders: end a quiz so the results can be shown. */
export function useCloseQuiz(sessionId: string) {
  const church = useChurch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (quizId: string) => post<void>(church.api(`/quizzes/${quizId}/close`)),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: quizKeys.forSession(church.slug, sessionId) }),
  });
}
