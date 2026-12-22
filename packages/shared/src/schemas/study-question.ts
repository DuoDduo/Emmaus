/** The question box: questions sent in for whoever leads the study. */
export type StudyQuestionStatus = "open" | "answered" | "hidden";

export interface StudyQuestion {
  id: string;
  body: string;
  /** Null when asked without a name. */
  authorName: string | null;
  isGuest: boolean;
  isMine: boolean;
  status: StudyQuestionStatus;
  votes: number;
  voted: boolean;
  createdAt: string;
  answeredAt: string | null;
}
