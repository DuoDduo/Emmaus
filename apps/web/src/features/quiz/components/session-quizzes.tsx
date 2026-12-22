"use client";

import { Plus, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge, Button, buttonStyles, Card, CardTitle, EmptyState } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { useChurch } from "@/features/church/church-context";
import { useAddTemplate, useQuizTemplates, useSessionQuizzes } from "../api";
import { QUIZ_STATUS_LABELS } from "../quiz-status";
import { QuizReportPanel } from "./quiz-report";

/** The quizzes prepared for one session, on the leader's session page. */
export function SessionQuizzes({ sessionId }: { sessionId: string }) {
  const { href } = useChurch();
  const { data: quizzes, isPending, isError, error } = useSessionQuizzes(sessionId);
  const [browsing, setBrowsing] = useState(false);
  const [reportFor, setReportFor] = useState<string | null>(null);
  const templates = useQuizTemplates(browsing);
  const add = useAddTemplate(sessionId);

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-title">Quizzes</h2>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="ghost" onClick={() => setBrowsing((open) => !open)}>
            <Sparkles size={16} aria-hidden /> Ready-made
          </Button>
          <Link
            href={href(`admin/sessions/${sessionId}/quiz/new`)}
            className={buttonStyles("secondary", "sm")}
          >
            <Plus size={16} aria-hidden /> Write a quiz
          </Link>
        </div>
      </div>

      {browsing && (
        <Card className="flex flex-col gap-2">
          <p className="text-small text-text-2">
            Bible quizzes with the questions already written. Add one, then run it from the room.
          </p>
          {templates.data?.map((template) => (
            <div
              key={template.id}
              className="flex items-center justify-between gap-3 border-t border-line pt-2"
            >
              <span className="flex min-w-0 flex-col">
                <span className="text-body font-semibold text-text">{template.title}</span>
                <span className="text-small text-text-2">{template.description}</span>
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={add.isPending}
                onClick={() => add.mutate(template.id, { onSuccess: () => setBrowsing(false) })}
              >
                Add
              </Button>
            </div>
          ))}
          {add.error && <ErrorText>{add.error.message}</ErrorText>}
        </Card>
      )}

      {isPending && <p className="text-body text-text-2">Loading…</p>}
      {isError && (
        <p role="alert" className="text-body text-error">
          {error.message}
        </p>
      )}
      {quizzes?.length === 0 && (
        <EmptyState
          title="No quizzes yet"
          description="Write a few questions, or add a ready-made Bible quiz, then run it live from the room."
        />
      )}

      <ul className="flex flex-col gap-2">
        {quizzes?.map((quiz) => (
          <li key={quiz.id}>
            <Card className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-4">
                <div className="flex flex-col gap-0.5">
                  <CardTitle>{quiz.title}</CardTitle>
                  <p className="text-small text-text-2">
                    {quiz.questions.length} question{quiz.questions.length === 1 ? "" : "s"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge>{QUIZ_STATUS_LABELS[quiz.status]}</Badge>
                  {quiz.status !== "draft" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setReportFor((open) => (open === quiz.id ? null : quiz.id))}
                    >
                      {reportFor === quiz.id ? "Hide report" : "Report"}
                    </Button>
                  )}
                </div>
              </div>
              {reportFor === quiz.id && <QuizReportPanel quizId={quiz.id} />}
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
