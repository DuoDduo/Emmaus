"use client";

import type { StudyQuestion, StudyQuestionStatus } from "@emmaus/shared";
import { ChevronUp, MessageCircleQuestion } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Badge, Button, Card, CardEyebrow, Checkbox } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { cn } from "@/lib/cn";
import { formatClockTime } from "@/lib/format";

const MAX = 500;

export interface QuestionBoxProps {
  questions: StudyQuestion[] | undefined;
  loading: boolean;
  error: Error | null;
  sending: boolean;
  onAsk: (body: string, anonymous: boolean, done: () => void) => void;
  onVote: (question: StudyQuestion) => void;
  /** Leaders only: answered, hidden, or open again. */
  onStatus?: (question: StudyQuestion, status: StudyQuestionStatus) => void;
  /** Members: take back their own open question. */
  onRemove?: (question: StudyQuestion) => void;
}

/**
 * The question box: send a question for whoever leads the study (with your name, or
 * without it), and lift up others you also want answered. It is kept apart from the
 * chat, so no question gets lost. Leaders see the most wanted first and mark each one
 * answered when they have dealt with it.
 */
export function QuestionBox({
  questions,
  loading,
  error,
  sending,
  onAsk,
  onVote,
  onStatus,
  onRemove,
}: QuestionBoxProps) {
  const [body, setBody] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [view, setView] = useState<"open" | "answered">("open");
  const leader = Boolean(onStatus);
  const open = questions?.filter((q) => q.status === "open") ?? [];
  const done = questions?.filter((q) => q.status === "answered") ?? [];
  const hidden = questions?.filter((q) => q.status === "hidden") ?? [];
  const shown = view === "open" ? open : done;

  function submit(event: FormEvent) {
    event.preventDefault();
    const text = body.trim();
    if (text.length < 3) return;
    onAsk(text, anonymous, () => {
      setBody("");
      setAnonymous(false);
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <Card className="flex flex-col gap-2">
        <CardEyebrow>Ask a question</CardEyebrow>
        <form onSubmit={submit} className="flex flex-col gap-2">
          <label htmlFor="question-box-body" className="sr-only">
            Your question
          </label>
          <textarea
            id="question-box-body"
            value={body}
            maxLength={MAX}
            rows={3}
            onChange={(event) => setBody(event.target.value)}
            placeholder="What would you like the study to answer?"
            className={cn(
              "w-full resize-none rounded-input border border-line bg-surface px-3 py-2",
              "text-body text-text placeholder:text-text-2 focus:outline-2 focus:outline-action",
            )}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Checkbox
              label="Ask without my name"
              checked={anonymous}
              onChange={(event) => setAnonymous(event.target.checked)}
            />
            <Button type="submit" size="sm" disabled={sending || body.trim().length < 3}>
              Send question
            </Button>
          </div>
        </form>
      </Card>

      <div role="tablist" aria-label="Questions" className="grid grid-cols-2 gap-1">
        {(
          [
            ["open", `Waiting (${open.length})`],
            ["answered", `Answered (${done.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={view === id}
            onClick={() => setView(id)}
            className={cn(
              "h-9 rounded-input text-small font-semibold",
              view === id ? "bg-chip text-text" : "text-text-2 hover:bg-panel",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {loading && <p className="text-small text-text-2">Loading questions…</p>}
      {!loading && shown.length === 0 && (
        <div className="flex flex-col items-center gap-2 px-2 py-6 text-center">
          <MessageCircleQuestion size={28} className="text-text-2" aria-hidden />
          <p className="text-small text-text-2">
            {view === "open"
              ? "No questions waiting. Ask one above, and it stays here until it is answered."
              : "No questions answered yet."}
          </p>
        </div>
      )}

      <ul className="flex flex-col gap-2">
        {shown.map((question) => (
          <QuestionRow
            key={question.id}
            question={question}
            onVote={onVote}
            onStatus={onStatus}
            onRemove={onRemove}
          />
        ))}
      </ul>

      {leader && hidden.length > 0 && (
        <details className="text-small text-text-2">
          <summary className="cursor-pointer">Hidden by a leader ({hidden.length})</summary>
          <ul className="mt-2 flex flex-col gap-2">
            {hidden.map((question) => (
              <QuestionRow
                key={question.id}
                question={question}
                onVote={onVote}
                onStatus={onStatus}
              />
            ))}
          </ul>
        </details>
      )}

      {error && <ErrorText>{error.message}</ErrorText>}
    </div>
  );
}

function QuestionRow({
  question,
  onVote,
  onStatus,
  onRemove,
}: {
  question: StudyQuestion;
  onVote: QuestionBoxProps["onVote"];
  onStatus?: QuestionBoxProps["onStatus"];
  onRemove?: QuestionBoxProps["onRemove"];
}) {
  const answered = question.status === "answered";
  return (
    <li className="flex gap-3 rounded-card border border-line bg-surface p-3">
      <button
        type="button"
        onClick={() => onVote(question)}
        disabled={question.status === "hidden"}
        aria-pressed={question.voted}
        aria-label={
          question.voted
            ? `Take back your vote. ${question.votes} want this answered`
            : `I want this answered too. ${question.votes} so far`
        }
        className={cn(
          "flex h-14 w-11 shrink-0 flex-col items-center justify-center rounded-input border",
          "text-small font-semibold tabular-nums",
          question.voted
            ? "border-action bg-chip text-text"
            : "border-line text-text-2 hover:bg-panel",
        )}
      >
        <ChevronUp size={18} aria-hidden />
        {question.votes}
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="whitespace-pre-wrap break-words text-body text-text">{question.body}</p>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-text-2">
          <span>{question.authorName ?? "Asked without a name"}</span>
          <span aria-hidden>·</span>
          <span>{formatClockTime(question.createdAt)}</span>
          {question.isMine && <Badge>Yours</Badge>}
          {answered && <Badge tone="success">Answered</Badge>}
        </p>
        {(onStatus || (onRemove && question.isMine && !answered)) && (
          <div className="flex flex-wrap gap-1 pt-1">
            {onStatus && question.status !== "answered" && (
              <Button size="sm" variant="secondary" onClick={() => onStatus(question, "answered")}>
                Mark answered
              </Button>
            )}
            {onStatus && question.status !== "open" && (
              <Button size="sm" variant="ghost" onClick={() => onStatus(question, "open")}>
                Open again
              </Button>
            )}
            {onStatus && question.status !== "hidden" && (
              <Button size="sm" variant="ghost" onClick={() => onStatus(question, "hidden")}>
                Hide
              </Button>
            )}
            {onRemove && question.isMine && !answered && !onStatus && (
              <Button size="sm" variant="ghost" onClick={() => onRemove(question)}>
                Remove
              </Button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}
