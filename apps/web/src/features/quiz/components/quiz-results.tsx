"use client";

import { Check, Flame, X } from "lucide-react";
import { Card, CardEyebrow } from "@/components/ui";
import { useMe } from "@/features/auth/api";
import { cn } from "@/lib/cn";
import { useQuestionResults, useStandings } from "../api";
import { Confetti, OPTION_STYLES, ordinal, Podium, RankBoard } from "./game";

/**
 * After a question's time is up: whether you got it (and the points), the right
 * answer, how many picked each option, and the top five with who moved up.
 */
export function QuestionResultsView({ questionId }: { questionId: string }) {
  const results = useQuestionResults(questionId);
  const me = useMe().data;
  const data = results.data;

  if (results.isPending) {
    return <p className="px-1 py-6 text-center text-small text-text-2">Counting answers…</p>;
  }
  if (results.isError || !data) {
    return <p className="text-small text-error">{results.error?.message}</p>;
  }

  const total = Math.max(
    1,
    data.counts.reduce((sum, count) => sum + count, 0),
  );
  const mine = data.me;

  return (
    <div className="flex flex-col gap-3">
      {mine && (
        <Card
          className={cn(
            "flex items-center gap-3",
            mine.correct ? "border-success bg-success/10" : "border-line",
          )}
        >
          <span
            className={cn(
              "grid size-10 shrink-0 place-items-center rounded-full",
              mine.correct ? "bg-success text-white" : "bg-chip text-text-2",
            )}
            aria-hidden
          >
            {mine.correct ? <Check size={22} /> : <X size={22} />}
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="font-display text-title text-text">
              {mine.correct
                ? `Correct! +${mine.points.toLocaleString()}`
                : mine.answered
                  ? "Not this time"
                  : "No answer this time"}
            </p>
            <p className="text-small text-text-2">
              {mine.rank ? `You are ${ordinal(mine.rank)} with ` : "You have "}
              {mine.totalPoints.toLocaleString()} points
            </p>
          </div>
          {mine.streak >= 2 && (
            <span className="inline-flex items-center gap-1 rounded-pill bg-chip px-2 py-1 text-small font-semibold text-text">
              <Flame size={14} aria-hidden /> {mine.streak} in a row
            </span>
          )}
        </Card>
      )}

      <Card className="flex flex-col gap-3">
        <CardEyebrow>
          Question {data.position + 1} of {data.totalQuestions} · {data.answered} answered
        </CardEyebrow>
        <p className="font-display text-title text-text">{data.prompt}</p>
        <ul className="flex flex-col gap-1.5">
          {data.options.map((option, index) => {
            const style = OPTION_STYLES[index % OPTION_STYLES.length]!;
            const right = index === data.correctIndex;
            const share = (data.counts[index] ?? 0) / total;
            return (
              <li key={index} className="flex flex-col gap-1">
                <div className="flex items-center gap-2 text-small">
                  <span
                    className={cn(
                      "grid size-6 shrink-0 place-items-center rounded-md text-label font-bold",
                      style.tile,
                    )}
                    aria-hidden
                  >
                    {style.letter}
                  </span>
                  <span
                    className={cn("flex-1 text-text", right ? "font-semibold" : "text-text-2")}
                  >
                    {option}
                    {right && <span className="sr-only"> (right answer)</span>}
                  </span>
                  {right && <Check size={16} className="text-success" aria-hidden />}
                  <span className="w-6 text-right tabular-nums text-text-2">
                    {data.counts[index] ?? 0}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-panel">
                  <div
                    className={cn("h-full rounded-full", right ? style.bar : "bg-line")}
                    style={{ width: `${Math.round(share * 100)}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card className="flex flex-col gap-3">
        <CardEyebrow>{data.isLast ? "Final scores" : "Top five so far"}</CardEyebrow>
        <RankBoard entries={data.leaderboard} meId={me?.id} />
      </Card>
    </div>
  );
}

/** The end of the quiz: confetti, the podium, the top ten and your own place. */
export function Celebration({ quizId }: { quizId: string }) {
  const standings = useStandings(quizId);
  const me = useMe().data;
  const data = standings.data;

  if (standings.isPending) {
    return <p className="px-1 py-6 text-center text-small text-text-2">Adding up the scores…</p>;
  }
  if (standings.isError || !data) {
    return <p className="text-small text-error">{standings.error?.message}</p>;
  }

  return (
    <Card className="relative flex flex-col gap-4 overflow-hidden">
      {data.players > 0 && <Confetti />}
      <div className="flex flex-col items-center gap-1 text-center">
        <CardEyebrow>Quiz finished</CardEyebrow>
        <p className="font-display text-h2 text-text">
          {data.leaderboard[0]
            ? `${data.leaderboard[0].displayName} wins!`
            : "Well done, everyone"}
        </p>
        <p className="text-small text-text-2">
          {data.players} {data.players === 1 ? "person" : "people"} played {data.questions}{" "}
          {data.questions === 1 ? "question" : "questions"}
        </p>
      </div>
      {data.leaderboard.length > 0 && <Podium entries={data.leaderboard} />}
      {data.me && (
        <p className="rounded-input bg-chip px-3 py-2 text-center text-body font-semibold text-text">
          You finished {ordinal(data.me.rank)} with {data.me.points.toLocaleString()} points (
          {data.me.correct} right)
        </p>
      )}
      {data.leaderboard.length > 3 && (
        <RankBoard entries={data.leaderboard.slice(3)} meId={me?.id} />
      )}
    </Card>
  );
}
