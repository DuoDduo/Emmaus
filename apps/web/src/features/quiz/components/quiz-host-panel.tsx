"use client";

import { useState } from "react";
import { Button, Card, CardEyebrow } from "@/components/ui";
import { useRoomMessages } from "@/features/room/use-room-messages";
import { useCloseQuiz, useOpenQuestion, useSessionQuizzes } from "../api";
import { Leaderboard } from "./leaderboard";
import { QuizBuilder } from "./quiz-builder";

/**
 * The leader's side of a live quiz, inside the room: pick a quiz, show each
 * question to everyone, then end it and show the results board.
 */
export function QuizHostPanel({ sessionId }: { sessionId: string }) {
  const { data: quizzes, isPending } = useSessionQuizzes(sessionId);
  const open = useOpenQuestion(sessionId);
  const close = useCloseQuiz(sessionId);
  const { broadcast } = useRoomMessages();
  const [activeId, setActiveId] = useState<string>();
  const [resultsFor, setResultsFor] = useState<string>();
  const [writing, setWriting] = useState(false);

  if (isPending) return null;

  if (writing) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <CardEyebrow>New quiz</CardEyebrow>
          <Button size="sm" variant="ghost" onClick={() => setWriting(false)}>
            Back
          </Button>
        </div>
        <QuizBuilder sessionId={sessionId} onSaved={() => setWriting(false)} />
      </div>
    );
  }

  if (resultsFor) {
    return (
      <div className="flex flex-col gap-2">
        <Leaderboard quizId={resultsFor} />
        <Button
          variant="ghost"
          size="sm"
          className="self-start"
          onClick={() => {
            setResultsFor(undefined);
            setActiveId(undefined);
          }}
        >
          Back to quizzes
        </Button>
      </div>
    );
  }

  const quiz = quizzes?.find((q) => q.id === activeId);

  if (!quiz) {
    const ready = quizzes?.filter((q) => q.status !== "closed") ?? [];
    return (
      <Card className="flex flex-col gap-3">
        <CardEyebrow>Run a quiz</CardEyebrow>
        {ready.length === 0 && (
          <p className="text-small text-text-2">No quizzes ready yet. Write one here.</p>
        )}
        {ready.map((q) => (
          <Button
            key={q.id}
            variant="secondary"
            size="sm"
            className="justify-between"
            onClick={() => setActiveId(q.id)}
          >
            {q.title}
            <span className="text-text-2">{q.questions.length} questions</span>
          </Button>
        ))}
        <Button size="sm" variant="ghost" className="self-start" onClick={() => setWriting(true)}>
          Write a new quiz
        </Button>
      </Card>
    );
  }

  const next = quiz.questions.find((q) => !q.openedAt);
  const current = quiz.questions.filter((q) => q.openedAt).at(-1);

  function showNext() {
    if (!next) return;
    open.mutate(next.id, {
      onSuccess: () =>
        broadcast({
          type: "quiz.question",
          questionId: next.id,
          prompt: next.prompt,
          options: next.options,
          timeLimitSeconds: next.timeLimitSeconds,
        }),
    });
  }

  function finish() {
    if (!quiz) return;
    const quizId = quiz.id;
    close.mutate(quizId, {
      onSuccess: () => {
        broadcast({ type: "quiz.results", quizId });
        setResultsFor(quizId);
      },
    });
  }

  const error = open.error ?? close.error;

  return (
    <Card className="flex flex-col gap-3">
      <CardEyebrow>{quiz.title}</CardEyebrow>

      {current && (
        <div className="flex flex-col gap-1">
          <p className="text-small text-text-2">
            Question {current.position + 1} of {quiz.questions.length}
          </p>
          <p className="font-display text-title">{current.prompt}</p>
          <p className="text-small text-success">
            Answer: {current.options[current.correctIndex]}
          </p>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {next && (
          <Button size="sm" onClick={showNext} disabled={open.isPending}>
            {current ? "Next question" : "Show question 1"}
          </Button>
        )}
        <Button
          size="sm"
          variant={next ? "secondary" : "primary"}
          onClick={finish}
          disabled={close.isPending}
        >
          End quiz and show results
        </Button>
      </div>

      {error && (
        <p role="alert" className="text-small text-error">
          {error.message}
        </p>
      )}
    </Card>
  );
}
