"use client";

import type {
  CreateQuizInput,
  LeaderboardEntry,
  PublicQuestion,
  QuestionResults,
  QuizDetail,
  QuizReport,
  QuizSummary,
  QuizTemplate,
  Standings,
} from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useChurch } from "@/features/church/church-context";
import { api, post } from "@/lib/api-client";

export const quizKeys = {
  all: (slug: string) => ["quizzes", slug] as const,
  forSession: (slug: string, sessionId: string) =>
    ["quizzes", slug, "session", sessionId] as const,
  results: (slug: string, quizId: string) => ["quizzes", slug, quizId, "results"] as const,
  standings: (slug: string, quizId: string) => ["quizzes", slug, quizId, "standings"] as const,
  question: (slug: string, questionId: string) =>
    ["quizzes", slug, "question", questionId] as const,
  progress: (slug: string, questionId: string) =>
    ["quizzes", slug, "question", questionId, "progress"] as const,
  templates: (slug: string) => ["quizzes", slug, "templates"] as const,
  report: (slug: string, quizId: string) => ["quizzes", slug, quizId, "report"] as const,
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

/** After a question's time is up: the answer, how many picked each option, the board. */
export function useQuestionResults(questionId: string | undefined) {
  const church = useChurch();
  return useQuery({
    queryKey: quizKeys.question(church.slug, questionId ?? ""),
    queryFn: () => api<QuestionResults>(church.api(`/quizzes/questions/${questionId}/results`)),
    enabled: Boolean(questionId),
    // The clock may end a moment before the server agrees; try again shortly.
    retry: 3,
    retryDelay: 1500,
  });
}

/** Leaders: how many have answered the open question, every two seconds. */
export function useQuestionProgress(questionId: string | undefined, running: boolean) {
  const church = useChurch();
  return useQuery({
    queryKey: quizKeys.progress(church.slug, questionId ?? ""),
    queryFn: () =>
      api<{ answered: number }>(church.api(`/quizzes/questions/${questionId}/progress`)),
    enabled: Boolean(questionId) && running,
    refetchInterval: running ? 2000 : false,
  });
}

/** The final board, for the celebration. */
export function useStandings(quizId: string | undefined) {
  const church = useChurch();
  return useQuery({
    queryKey: quizKeys.standings(church.slug, quizId ?? ""),
    queryFn: () => api<Standings>(church.api(`/quizzes/${quizId}/standings`)),
    enabled: Boolean(quizId),
    retry: 3,
    retryDelay: 1500,
  });
}

/** Looking back on a quiz: who attempted, passed and missed, and each question's answer.
 * Members get the review and their own result once the quiz has ended. */
export function useQuizReport(quizId: string | undefined, enabled = true) {
  const church = useChurch();
  return useQuery({
    queryKey: quizKeys.report(church.slug, quizId ?? ""),
    queryFn: () => api<QuizReport>(church.api(`/quizzes/${quizId}/report`)),
    enabled: Boolean(quizId) && enabled,
    retry: 2,
    retryDelay: 1500,
  });
}

/** Leaders: the ready-made Bible quizzes. */
export function useQuizTemplates(enabled = true) {
  const church = useChurch();
  return useQuery({
    queryKey: quizKeys.templates(church.slug),
    queryFn: () => api<QuizTemplate[]>(church.api("/quizzes/templates")),
    enabled,
    staleTime: Infinity,
  });
}

/** Leaders: add a ready-made quiz to a session. */
export function useAddTemplate(sessionId: string) {
  const church = useChurch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (templateId: string) =>
      post<QuizSummary>(church.api("/quizzes/from-template"), { sessionId, templateId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: quizKeys.all(church.slug) }),
  });
}
