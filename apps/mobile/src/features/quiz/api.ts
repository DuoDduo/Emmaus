import type {
  CreateQuizInput,
  PublicQuestion,
  QuestionResults,
  QuizDetail,
  QuizReport,
  QuizStatus,
  QuizSummary,
  QuizTemplate,
  Standings,
} from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { churchApi } from "@/features/church/api";
import { useChurchSlug } from "@/features/church/church-slug";
import { api, send } from "@/lib/api-client";

/** How each quiz state is named on screen. */
export const QUIZ_STATUS_LABELS: Record<QuizStatus, string> = {
  draft: "Ready",
  open: "Running",
  closed: "Finished",
};

/** Everything about quizzes in one church is kept under ["quizzes", slug, ...]. */
function useQuizzes() {
  const slug = useChurchSlug();
  return { slug, path: (rest = "") => churchApi(slug, `/quizzes${rest}`) };
}

/** Leaders: change something, then reload this church's quizzes. */
function useQuizChange<Input, Result>(run: (input: Input) => Promise<Result>) {
  const slug = useChurchSlug();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["quizzes", slug] }),
  });
}

/** Sends the member's answer. The server times and scores it. */
export function useSubmitAnswer() {
  const { path } = useQuizzes();
  return useMutation({
    mutationFn: ({ questionId, choiceIndex }: { questionId: string; choiceIndex: number }) =>
      send("POST", path(`/questions/${questionId}/answers`), { choiceIndex }),
  });
}

/** Leaders: every quiz for a session, with questions and answers. */
export function useSessionQuizzes(sessionId: string) {
  const { slug, path } = useQuizzes();
  return useQuery({
    queryKey: ["quizzes", slug, "session", sessionId],
    queryFn: () => api<QuizDetail[]>(path(`?sessionId=${encodeURIComponent(sessionId)}`)),
  });
}

export function useCreateQuiz() {
  const { path } = useQuizzes();
  return useQuizChange((input: CreateQuizInput) => send<QuizSummary>("POST", path(), input));
}

/** Leaders: start the clock on a question. The caller then sends it to the room. */
export function useOpenQuestion() {
  const { path } = useQuizzes();
  return useQuizChange((questionId: string) =>
    send<PublicQuestion>("POST", path(`/questions/${questionId}/open`)),
  );
}

/** Leaders: end a quiz so the results can be shown. */
export function useCloseQuiz() {
  const { path } = useQuizzes();
  return useQuizChange((quizId: string) => send("POST", path(`/${quizId}/close`)));
}

/** After a question's time is up: the answer, how many picked each option, the board. */
export function useQuestionResults(questionId: string) {
  const { slug, path } = useQuizzes();
  return useQuery({
    queryKey: ["quizzes", slug, "question", questionId],
    queryFn: () => api<QuestionResults>(path(`/questions/${questionId}/results`)),
    // The clock may end a moment before the server agrees; try again shortly.
    retry: 3,
    retryDelay: 1500,
  });
}

/** Leaders: how many have answered the open question, every two seconds. */
export function useQuestionProgress(questionId: string | undefined) {
  const { slug, path } = useQuizzes();
  return useQuery({
    queryKey: ["quizzes", slug, "question", questionId, "progress"],
    queryFn: () => api<{ answered: number }>(path(`/questions/${questionId}/progress`)),
    enabled: Boolean(questionId),
    refetchInterval: 2000,
  });
}

/** The final board, for the celebration. */
export function useStandings(quizId: string) {
  const { slug, path } = useQuizzes();
  return useQuery({
    queryKey: ["quizzes", slug, quizId, "standings"],
    queryFn: () => api<Standings>(path(`/${quizId}/standings`)),
    retry: 3,
    retryDelay: 1500,
  });
}

/** Looking back on a quiz. Leaders get everyone by name; members get the review and their
 * own result once the quiz has ended. */
export function useQuizReport(quizId: string, enabled = true) {
  const { slug, path } = useQuizzes();
  return useQuery({
    queryKey: ["quizzes", slug, quizId, "report"],
    queryFn: () => api<QuizReport>(path(`/${quizId}/report`)),
    enabled,
    retry: 2,
    retryDelay: 1500,
  });
}

/** Leaders: the ready-made Bible quizzes. */
export function useQuizTemplates() {
  const { slug, path } = useQuizzes();
  return useQuery({
    queryKey: ["quizzes", slug, "templates"],
    queryFn: () => api<QuizTemplate[]>(path("/templates")),
    staleTime: Infinity,
  });
}

/** Leaders: add a ready-made quiz to a session. */
export function useAddTemplate(sessionId: string) {
  const { path } = useQuizzes();
  return useQuizChange((templateId: string) =>
    send<QuizSummary>("POST", path("/from-template"), { sessionId, templateId }),
  );
}
