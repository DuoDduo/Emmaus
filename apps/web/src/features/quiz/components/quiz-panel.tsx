"use client";

import type { RealtimeMessage } from "@emmaus/shared";
import { useState } from "react";
import { Card, CardEyebrow } from "@/components/ui";
import { cn } from "@/lib/cn";
import { canLead, useRoomMessages } from "../../room/use-room-messages";
import { useSubmitAnswer } from "../api";
import { CountdownRing, OPTION_STYLES, useSecondsLeft } from "./game";
import { MyQuizReview } from "./quiz-report";
import { Celebration, QuestionResultsView } from "./quiz-results";

type OpenQuestion = Extract<RealtimeMessage, { type: "quiz.question" }>;

type Stage =
  | { kind: "idle" }
  | { kind: "question"; question: OpenQuestion; startedAt: number }
  | { kind: "reveal"; questionId: string }
  | { kind: "final"; quizId: string };

/**
 * The member's side of the quiz game: a question appears when the leader opens it
 * with a countdown, they tap a lettered answer (faster right answers score more),
 * then everyone sees the answer and the top five, and the end has a celebration.
 */
export function QuizPanel() {
  const [stage, setStage] = useState<Stage>({ kind: "idle" });
  const [chosen, setChosen] = useState<number>();
  const answer = useSubmitAnswer();

  useRoomMessages((message, _from, sender) => {
    if (!canLead(sender)) return;
    if (message.type === "quiz.question") {
      setStage({ kind: "question", question: message, startedAt: Date.now() });
      setChosen(undefined);
      answer.reset();
    }
    if (message.type === "quiz.reveal")
      setStage({ kind: "reveal", questionId: message.questionId });
    if (message.type === "quiz.results") setStage({ kind: "final", quizId: message.quizId });
  });

  const question = stage.kind === "question" ? stage.question : undefined;
  const { left, fraction } = useSecondsLeft(
    stage.kind === "question" ? stage.startedAt : undefined,
    question?.timeLimitSeconds,
  );

  if (stage.kind === "idle") return null;
  if (stage.kind === "reveal") return <QuestionResultsView questionId={stage.questionId} />;
  if (stage.kind === "final") {
    return (
      <div className="flex flex-col gap-3">
        <Celebration quizId={stage.quizId} />
        <MyQuizReview quizId={stage.quizId} />
      </div>
    );
  }

  const q = stage.question;
  const locked = chosen !== undefined || left === 0;

  function choose(index: number) {
    if (locked) return;
    setChosen(index);
    answer.mutate({ questionId: q.questionId, choiceIndex: index });
  }

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <CardEyebrow>Quiz</CardEyebrow>
          <p className="font-display text-title text-text">{q.prompt}</p>
        </div>
        <CountdownRing left={left} fraction={fraction} />
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {q.options.map((option, index) => {
          const style = OPTION_STYLES[index % OPTION_STYLES.length]!;
          const picked = chosen === index;
          return (
            <button
              key={index}
              type="button"
              disabled={locked}
              onClick={() => choose(index)}
              aria-pressed={picked}
              className={cn(
                "flex min-h-14 items-center gap-3 rounded-input px-3 py-2 text-left",
                "text-body font-semibold shadow-sm transition",
                style.tile,
                locked && !picked && "opacity-40",
                picked && "ring-4 ring-offset-2 ring-offset-surface ring-[#c8f04a]",
                !locked && "hover:brightness-110 active:scale-[0.98]",
              )}
            >
              <span
                className="grid size-8 shrink-0 place-items-center rounded-md bg-black/15 text-small font-bold"
                aria-hidden
              >
                {style.letter}
              </span>
              <span className="min-w-0 flex-1">{option}</span>
            </button>
          );
        })}
      </div>

      <p className="text-center text-small text-text-2" aria-live="polite">
        {answer.isError
          ? answer.error.message
          : chosen !== undefined
            ? "Answer locked in. The result shows when time is up."
            : left === 0
              ? "Time is up."
              : "Faster right answers score more points."}
      </p>
    </Card>
  );
}
