"use client";

import type {
  CreateQuizInput,
  LeaderboardEntry,
  PublicQuestion,
  QuizDetail,
  QuizSummary,
} from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, post } from "@/lib/api-client";

export const quizKeys = {
  all: ["quizzes"] as const,
  forSession: (sessionId: string) => ["quizzes", "session", sessionId] as const,
  results: (quizId: string) => ["quizzes", quizId, "results"] as const,
};

interface AnswerInput {
  questionId: string;
  choiceIndex: number;
}

/** Sends the member's answer. The API times and scores it. */
export function useSubmitAnswer() {
  return useMutation({
    mutationFn: ({ questionId, choiceIndex }: AnswerInput) =>
      post<{ accepted: boolean }>(`/quizzes/questions/${questionId}/answers`, { choiceIndex }),
  });
}

/** The top 10 for a finished quiz. */
export function useLeaderboard(quizId: string) {
  return useQuery({
    queryKey: quizKeys.results(quizId),
    queryFn: () => api<LeaderboardEntry[]>(`/quizzes/${quizId}/results`),
  });
}

/** Leaders: every quiz for a session, with questions and answers. */
export function useSessionQuizzes(sessionId: string) {
  return useQuery({
    queryKey: quizKeys.forSession(sessionId),
    queryFn: () => api<QuizDetail[]>(`/quizzes?sessionId=${sessionId}`),
  });
}

export function useCreateQuiz() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateQuizInput) => post<QuizSummary>("/quizzes", input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: quizKeys.all }),
  });
}

/** Leaders: start the clock on a question. The caller then sends it to the room. */
export function useOpenQuestion(sessionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (questionId: string) =>
      post<PublicQuestion>(`/quizzes/questions/${questionId}/open`),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: quizKeys.forSession(sessionId) }),
  });
}

/** Leaders: end a quiz so the results can be shown. */
export function useCloseQuiz(sessionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (quizId: string) => post<void>(`/quizzes/${quizId}/close`),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: quizKeys.forSession(sessionId) }),
  });
}
