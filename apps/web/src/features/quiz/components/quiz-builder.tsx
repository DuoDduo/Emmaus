"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Card, Input } from "@/components/ui";
import { useChurch } from "@/features/church/church-context";
import { useCreateQuiz } from "../api";
import { newQuestion, QuestionEditor, type DraftQuestion } from "./question-editor";

const MAX_QUESTIONS = 30;

/** Checks the quiz in plain words before anything is sent. */
function findProblem(title: string, questions: DraftQuestion[]): string | undefined {
  if (title.trim().length < 3) return "Give the quiz a title (at least 3 letters).";
  for (const [index, question] of questions.entries()) {
    const number = index + 1;
    if (question.prompt.trim().length < 3) return `Write question ${number}.`;
    if (question.options.some((option) => !option.trim())) {
      return `Question ${number} has an empty answer. Fill it in or remove it.`;
    }
  }
  return undefined;
}

/** Leaders write a quiz for a session. It is run live from the room. */
/**
 * `onSaved` keeps the leader where they are (the room's Quiz tab); without it, saving
 * goes back to the session's admin page.
 */
export function QuizBuilder({ sessionId, onSaved }: { sessionId: string; onSaved?: () => void }) {
  const router = useRouter();
  const { href } = useChurch();
  const create = useCreateQuiz();
  const [title, setTitle] = useState("");
  const [questions, setQuestions] = useState<DraftQuestion[]>([newQuestion()]);
  const [problem, setProblem] = useState<string>();

  function update(index: number, next: DraftQuestion) {
    setQuestions((all) => all.map((q, i) => (i === index ? next : q)));
  }

  function remove(index: number) {
    setQuestions((all) => all.filter((_, i) => i !== index));
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found = findProblem(title, questions);
    setProblem(found);
    if (found) return;

    create.mutate(
      {
        sessionId,
        title: title.trim(),
        questions: questions.map((q) => ({
          ...q,
          prompt: q.prompt.trim(),
          options: q.options.map((option) => option.trim()),
        })),
      },
      {
        onSuccess: () => (onSaved ? onSaved() : router.push(href(`admin/sessions/${sessionId}`))),
      },
    );
  }

  const error = problem ?? (create.isError ? create.error.message : undefined);

  return (
    <form onSubmit={handleSubmit} className="flex max-w-2xl flex-col gap-4">
      <Card>
        <Input
          label="Quiz title"
          placeholder="The road to Emmaus"
          maxLength={120}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      </Card>

      {questions.map((question, index) => (
        <QuestionEditor
          key={index}
          number={index + 1}
          question={question}
          onChange={(next) => update(index, next)}
          onRemove={questions.length > 1 ? () => remove(index) : undefined}
        />
      ))}

      {questions.length < MAX_QUESTIONS && (
        <Button
          variant="secondary"
          className="self-start"
          onClick={() => setQuestions((all) => [...all, newQuestion()])}
        >
          <Plus size={16} aria-hidden /> Add a question
        </Button>
      )}

      {error && (
        <p role="alert" className="text-small text-error">
          {error}
        </p>
      )}
      <Button type="submit" className="self-start" disabled={create.isPending}>
        {create.isPending ? "Saving…" : "Save quiz"}
      </Button>
    </form>
  );
}
