import type { QuizStatus } from "@emmaus/shared";

/** How each quiz state is named on screen. */
export const QUIZ_STATUS_LABELS: Record<QuizStatus, string> = {
  draft: "Ready",
  open: "Running",
  closed: "Finished",
};
