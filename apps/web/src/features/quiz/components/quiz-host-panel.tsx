"use client";

import { Sparkles } from "lucide-react";
import { useState } from "react";
import { Button, Card, CardEyebrow } from "@/components/ui";
import { useRoomMessages } from "@/features/room/use-room-messages";
import { cn } from "@/lib/cn";
import {
  useAddTemplate,
  useCloseQuiz,
  useOpenQuestion,
  useQuestionProgress,
  useQuizTemplates,
  useSessionQuizzes,
} from "../api";
import { CountdownRing, OPTION_STYLES, useSecondsLeft } from "./game";
import { QuizBuilder } from "./quiz-builder";
import { QuizReportPanel } from "./quiz-report";
import { Celebration, QuestionResultsView } from "./quiz-results";

type Stage =
  | { kind: "pick" }
  | { kind: "write" }
  | { kind: "ready-made" }
  | { kind: "lobby"; quizId: string }
  | { kind: "question"; quizId: string; questionId: string; startedAt: number }
  | { kind: "reveal"; quizId: string; questionId: string }
  | { kind: "final"; quizId: string };

/**
 * The leader's side of the quiz game, inside the room. Pick a quiz (written ahead, or
 * a ready-made one), then for each question: show it with the clock running and the
 * answers coming in, show the answer and the top five once time is up, and at the end
 * finish with the celebration for everyone.
 */
export function QuizHostPanel({ sessionId }: { sessionId: string }) {
  const { data: quizzes, isPending } = useSessionQuizzes(sessionId);
  const open = useOpenQuestion(sessionId);
  const close = useCloseQuiz(sessionId);
  const { broadcast } = useRoomMessages();
  const [stage, setStage] = useState<Stage>({ kind: "pick" });

  const quizId = "quizId" in stage ? stage.quizId : undefined;
  const quiz = quizzes?.find((q) => q.id === quizId);
  const current =
    stage.kind === "question" || stage.kind === "reveal"
      ? quiz?.questions.find((q) => q.id === stage.questionId)
      : undefined;
  const { left, fraction } = useSecondsLeft(
    stage.kind === "question" ? stage.startedAt : undefined,
    current?.timeLimitSeconds,
  );
  const progress = useQuestionProgress(
    stage.kind === "question" ? stage.questionId : undefined,
    stage.kind === "question",
  );

  if (isPending) return null;
  if (stage.kind === "write") {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <CardEyebrow>New quiz</CardEyebrow>
          <Button size="sm" variant="ghost" onClick={() => setStage({ kind: "pick" })}>
            Back
          </Button>
        </div>
        <QuizBuilder sessionId={sessionId} onSaved={() => setStage({ kind: "pick" })} />
      </div>
    );
  }
  if (stage.kind === "ready-made") {
    return <ReadyMade sessionId={sessionId} onDone={() => setStage({ kind: "pick" })} />;
  }

  if (stage.kind === "pick" || !quiz) {
    const ready = quizzes?.filter((q) => q.status !== "closed") ?? [];
    return (
      <Card className="flex flex-col gap-3">
        <CardEyebrow>Run a quiz</CardEyebrow>
        {ready.length === 0 && (
          <p className="text-small text-text-2">
            No quizzes ready yet. Write one, or pick a ready-made Bible quiz.
          </p>
        )}
        {ready.map((q) => (
          <Button
            key={q.id}
            variant="secondary"
            size="sm"
            className="justify-between"
            onClick={() => setStage({ kind: "lobby", quizId: q.id })}
          >
            {q.title}
            <span className="text-text-2">{q.questions.length} questions</span>
          </Button>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="ghost" onClick={() => setStage({ kind: "write" })}>
            Write a new quiz
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setStage({ kind: "ready-made" })}>
            <Sparkles size={16} aria-hidden /> Ready-made quizzes
          </Button>
        </div>
      </Card>
    );
  }

  const next = quiz.questions.find((q) => !q.openedAt);
  const error = open.error ?? close.error;

  function showNext() {
    if (!next || !quiz) return;
    const quizId = quiz.id;
    open.mutate(next.id, {
      onSuccess: () => {
        broadcast({
          type: "quiz.question",
          questionId: next.id,
          prompt: next.prompt,
          options: next.options,
          timeLimitSeconds: next.timeLimitSeconds,
        });
        setStage({ kind: "question", quizId, questionId: next.id, startedAt: Date.now() });
      },
    });
  }

  function reveal() {
    if (stage.kind !== "question") return;
    broadcast({ type: "quiz.reveal", quizId: stage.quizId, questionId: stage.questionId });
    setStage({ kind: "reveal", quizId: stage.quizId, questionId: stage.questionId });
  }

  function finish() {
    if (!quiz) return;
    const quizId = quiz.id;
    close.mutate(quizId, {
      onSuccess: () => {
        broadcast({ type: "quiz.results", quizId });
        setStage({ kind: "final", quizId });
      },
    });
  }

  if (stage.kind === "final") {
    return (
      <div className="flex flex-col gap-2">
        <Celebration quizId={stage.quizId} />
        <Card>
          <QuizReportPanel quizId={stage.quizId} />
        </Card>
        <Button
          variant="ghost"
          size="sm"
          className="self-start"
          onClick={() => setStage({ kind: "pick" })}
        >
          Back to quizzes
        </Button>
      </div>
    );
  }

  const controls = (
    <div className="flex flex-wrap gap-2">
      {next ? (
        <Button size="sm" onClick={showNext} disabled={open.isPending}>
          {stage.kind === "lobby" ? "Start: show question 1" : "Next question"}
        </Button>
      ) : null}
      {(stage.kind === "reveal" || stage.kind === "lobby") && (
        <Button
          size="sm"
          variant={next ? "secondary" : "primary"}
          onClick={finish}
          disabled={close.isPending}
        >
          {next ? "End quiz now" : "Finish and celebrate"}
        </Button>
      )}
    </div>
  );

  if (stage.kind === "reveal") {
    return (
      <div className="flex flex-col gap-3">
        <QuestionResultsView questionId={stage.questionId} />
        {controls}
        {error && <ErrorLine message={error.message} />}
      </div>
    );
  }

  if (stage.kind === "question" && current) {
    const timeUp = left === 0;
    return (
      <Card className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <CardEyebrow>
              {quiz.title} · question {current.position + 1} of {quiz.questions.length}
            </CardEyebrow>
            <p className="font-display text-title text-text">{current.prompt}</p>
          </div>
          <CountdownRing left={left} fraction={fraction} />
        </div>
        <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {current.options.map((option, index) => {
            const style = OPTION_STYLES[index % OPTION_STYLES.length]!;
            return (
              <li
                key={index}
                className={cn(
                  "flex items-center gap-2 rounded-input px-2.5 py-2 text-small font-semibold",
                  style.tile,
                  index !== current.correctIndex && "opacity-60",
                )}
              >
                <span aria-hidden>{style.letter}</span>
                <span className="flex-1">{option}</span>
                {index === current.correctIndex && <span className="text-label">ANSWER</span>}
              </li>
            );
          })}
        </ul>
        <p className="text-small text-text-2" aria-live="polite">
          {progress.data?.answered ?? 0} answered so far
        </p>
        <Button size="sm" onClick={reveal} disabled={!timeUp} className="self-start">
          {timeUp ? "Show the answer and scores" : `Answers close in ${left}s`}
        </Button>
        {error && <ErrorLine message={error.message} />}
      </Card>
    );
  }

  // Lobby: the quiz is chosen and nothing is showing yet.
  return (
    <Card className="flex flex-col gap-3">
      <CardEyebrow>{quiz.title}</CardEyebrow>
      <p className="text-small text-text-2">
        {quiz.questions.length} questions. Everyone answers on their own screen; faster right
        answers score more, and the top five show after each question.
      </p>
      {controls}
      <Button
        size="sm"
        variant="ghost"
        className="self-start"
        onClick={() => setStage({ kind: "pick" })}
      >
        Choose another quiz
      </Button>
      {error && <ErrorLine message={error.message} />}
    </Card>
  );
}

function ErrorLine({ message }: { message: string }) {
  return (
    <p role="alert" className="text-small text-error">
      {message}
    </p>
  );
}

/** The ready-made Bible quizzes: add one to this session, then run it. */
function ReadyMade({ sessionId, onDone }: { sessionId: string; onDone: () => void }) {
  const templates = useQuizTemplates();
  const add = useAddTemplate(sessionId);
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <CardEyebrow>Ready-made quizzes</CardEyebrow>
        <Button size="sm" variant="ghost" onClick={onDone}>
          Back
        </Button>
      </div>
      {templates.isPending && <p className="text-small text-text-2">Loading…</p>}
      <ul className="flex flex-col gap-2">
        {templates.data?.map((template) => (
          <li
            key={template.id}
            className="flex items-center justify-between gap-3 rounded-input border border-line p-3"
          >
            <span className="flex min-w-0 flex-col">
              <span className="text-body font-semibold text-text">{template.title}</span>
              <span className="text-small text-text-2">{template.description}</span>
            </span>
            <Button
              size="sm"
              variant="secondary"
              disabled={add.isPending}
              onClick={() => add.mutate(template.id, { onSuccess: onDone })}
            >
              Add
            </Button>
          </li>
        ))}
      </ul>
      {add.error && <ErrorLine message={add.error.message} />}
    </Card>
  );
}
