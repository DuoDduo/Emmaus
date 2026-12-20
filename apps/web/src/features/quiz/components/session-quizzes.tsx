"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { Badge, buttonStyles, Card, CardTitle, EmptyState } from "@/components/ui";
import { useChurch } from "@/features/church/church-context";
import { useSessionQuizzes } from "../api";
import { QUIZ_STATUS_LABELS } from "../quiz-status";

/** The quizzes prepared for one session, on the leader's session page. */
export function SessionQuizzes({ sessionId }: { sessionId: string }) {
  const { href } = useChurch();
  const { data: quizzes, isPending, isError, error } = useSessionQuizzes(sessionId);

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-title">Quizzes</h2>
        <Link
          href={href(`admin/sessions/${sessionId}/quiz/new`)}
          className={buttonStyles("secondary", "sm")}
        >
          <Plus size={16} aria-hidden /> Add a quiz
        </Link>
      </div>

      {isPending && <p className="text-body text-text-2">Loading…</p>}
      {isError && (
        <p role="alert" className="text-body text-error">
          {error.message}
        </p>
      )}
      {quizzes?.length === 0 && (
        <EmptyState
          title="No quizzes yet"
          description="Write a few questions now, then run them live from the room."
        />
      )}

      <ul className="flex flex-col gap-2">
        {quizzes?.map((quiz) => (
          <li key={quiz.id}>
            <Card className="flex items-center justify-between gap-4">
              <div className="flex flex-col gap-0.5">
                <CardTitle>{quiz.title}</CardTitle>
                <p className="text-small text-text-2">
                  {quiz.questions.length} question{quiz.questions.length === 1 ? "" : "s"}
                </p>
              </div>
              <Badge>{QUIZ_STATUS_LABELS[quiz.status]}</Badge>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
