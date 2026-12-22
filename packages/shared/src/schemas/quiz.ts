import { z } from "zod";
import { QUIZ_STATUSES, type QuizStatus } from "../constants";
import { DateTimeSchema, IdSchema } from "./common";

/** One question as a leader writes it. */
export const QuizQuestionInputSchema = z
  .object({
    prompt: z.string().trim().min(3).max(280),
    options: z.array(z.string().trim().min(1).max(120)).min(2).max(6),
    correctIndex: z.number().int().min(0),
    timeLimitSeconds: z.number().int().min(5).max(120).default(20),
  })
  .refine((q) => q.correctIndex < q.options.length, {
    message: "The correct answer must be one of the options",
    path: ["correctIndex"],
  });

/** Body of POST /quizzes (leaders only). */
export const CreateQuizSchema = z.object({
  sessionId: IdSchema,
  title: z.string().trim().min(3).max(120),
  questions: z.array(QuizQuestionInputSchema).min(1).max(30),
});

export type CreateQuizInput = z.infer<typeof CreateQuizSchema>;

/** A question as members see it: no correct answer included. */
export const PublicQuestionSchema = z.object({
  id: IdSchema,
  position: z.number().int(),
  prompt: z.string(),
  options: z.array(z.string()),
  timeLimitSeconds: z.number().int(),
  openedAt: DateTimeSchema.nullable(),
});

export type PublicQuestion = z.infer<typeof PublicQuestionSchema>;

/** Body of POST /quizzes/questions/:questionId/answers. */
export const SubmitAnswerSchema = z.object({
  choiceIndex: z.number().int().min(0).max(5),
});

export type SubmitAnswerInput = z.infer<typeof SubmitAnswerSchema>;

/** One row of the results board. */
export const LeaderboardEntrySchema = z.object({
  profileId: IdSchema,
  displayName: z.string(),
  points: z.number().int(),
  correct: z.number().int(),
});

export type LeaderboardEntry = z.infer<typeof LeaderboardEntrySchema>;

/** Response of POST /quizzes. */
export const QuizSummarySchema = z.object({
  id: IdSchema,
  title: z.string(),
  status: z.enum(QUIZ_STATUSES),
});

export type QuizSummary = z.infer<typeof QuizSummarySchema>;

/** A question as the leader running the quiz sees it, answer included. */
export const LeaderQuestionSchema = PublicQuestionSchema.extend({
  correctIndex: z.number().int(),
});

export type LeaderQuestion = z.infer<typeof LeaderQuestionSchema>;

/** A quiz with its questions, for the leader's controls (GET /quizzes?sessionId=). */
export const QuizDetailSchema = QuizSummarySchema.extend({
  questions: z.array(LeaderQuestionSchema),
});

export type QuizDetail = z.infer<typeof QuizDetailSchema>;

/** A place on the board; `previousRank` is where they stood before this question. */
export interface RankedEntry extends LeaderboardEntry {
  rank: number;
  previousRank: number | null;
}

export interface MyQuestionResult {
  answered: boolean;
  correct: boolean;
  /** Points for this question. */
  points: number;
  totalPoints: number;
  rank: number | null;
  /** Correct answers in a row, ending with this one. */
  streak: number;
}

/** After a question's time is up: the answer, the counts and the board so far. */
export interface QuestionResults {
  questionId: string;
  quizId: string;
  position: number;
  totalQuestions: number;
  isLast: boolean;
  prompt: string;
  options: string[];
  correctIndex: number;
  counts: number[];
  answered: number;
  leaderboard: RankedEntry[];
  me: MyQuestionResult | null;
}

/** The final board, for the celebration. */
export interface Standings {
  leaderboard: RankedEntry[];
  players: number;
  questions: number;
  me: { rank: number; points: number; correct: number } | null;
}

/** A ready-made quiz a leader can add in one tap. */
export interface QuizTemplate {
  id: string;
  title: string;
  description: string;
  questions: number;
}

/** One player's line in a quiz report. */
export interface ReportPerson {
  profileId: string;
  displayName: string;
  rank: number;
  points: number;
  correct: number;
  answered: number;
  passed: boolean;
}

/** One question looked back on, with what the viewer picked. */
export interface ReviewQuestion {
  questionId: string;
  position: number;
  prompt: string;
  options: string[];
  correctIndex: number;
  counts: number[];
  answered: number;
  correctCount: number;
  myChoice: number | null;
}

/** Looking back on a quiz. Leaders get everyone by name; members get the review and their
 * own line. Passing means at least half the questions right. */
export interface QuizReport {
  quizId: string;
  title: string;
  status: QuizStatus;
  questions: number;
  passMark: number;
  attempted: number;
  passed: number;
  people: ReportPerson[];
  didNotPlay: { profileId: string; displayName: string }[];
  review: ReviewQuestion[];
  me: ReportPerson | null;
}
