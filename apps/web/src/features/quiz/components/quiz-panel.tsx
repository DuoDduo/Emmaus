"use client";

import type { RealtimeMessage } from "@emmaus/shared";
import { useEffect, useState } from "react";
import { Button, Card, CardEyebrow } from "@/components/ui";
import { cn } from "@/lib/cn";
import { useRoomMessages } from "../../room/use-room-messages";
import { useSubmitAnswer } from "../api";
import { Leaderboard } from "./leaderboard";

type OpenQuestion = Extract<RealtimeMessage, { type: "quiz.question" }>;

/** Seconds left on the current question, counting down once a second. */
function useCountdown(seconds: number | undefined, key: string | undefined) {
  const [left, setLeft] = useState(seconds ?? 0);

  useEffect(() => {
    if (seconds === undefined) return;
    setLeft(seconds);
    const timer = setInterval(() => setLeft((s) => Math.max(s - 1, 0)), 1000);
    return () => clearInterval(timer);
  }, [seconds, key]);

  return left;
}

/**
 * The member's side of a live quiz: a question appears when the leader opens it,
 * the member taps an answer, and the results board appears at the end.
 */
export function QuizPanel() {
  const [question, setQuestion] = useState<OpenQuestion>();
  const [resultsFor, setResultsFor] = useState<string>();
  const [chosen, setChosen] = useState<number>();
  const answer = useSubmitAnswer();
  const secondsLeft = useCountdown(question?.timeLimitSeconds, question?.questionId);

  useRoomMessages((message) => {
    if (message.type === "quiz.question") {
      setQuestion(message);
      setChosen(undefined);
      answer.reset();
    }
    if (message.type === "quiz.results") {
      setQuestion(undefined);
      setResultsFor(message.quizId);
    }
  });

  if (resultsFor && !question) return <Leaderboard quizId={resultsFor} />;
  if (!question) return null;

  const locked = chosen !== undefined || secondsLeft === 0;

  function choose(index: number) {
    if (!question || locked) return;
    setChosen(index);
    answer.mutate({ questionId: question.questionId, choiceIndex: index });
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <CardEyebrow>Quiz</CardEyebrow>
        <span className="text-small font-semibold text-text-2" aria-live="polite">
          {secondsLeft}s
        </span>
      </div>
      <p className="font-display text-title">{question.prompt}</p>

      <div className="flex flex-col gap-2">
        {question.options.map((option, index) => (
          <Button
            key={option}
            variant="secondary"
            disabled={locked}
            onClick={() => choose(index)}
            className={cn("justify-start", chosen === index && "border-text")}
          >
            {option}
          </Button>
        ))}
      </div>

      {answer.isSuccess && <p className="text-small text-success">Answer received.</p>}
      {answer.isError && <p className="text-small text-error">{answer.error.message}</p>}
    </Card>
  );
}
