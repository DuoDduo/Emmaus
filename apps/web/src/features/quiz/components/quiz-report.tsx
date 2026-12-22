"use client";

import type { QuizReport, ReviewQuestion } from "@emmaus/shared";
import { Check, Download, Printer, X } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, CardEyebrow } from "@/components/ui";
import { cn } from "@/lib/cn";
import { downloadCsv, fileDate } from "@/lib/csv";
import { useQuizReport } from "../api";
import { OPTION_STYLES } from "./game";

function slug(text: string): string {
  return text.replace(/[^\w-]+/g, "-").toLowerCase();
}

function styleFor(index: number) {
  return OPTION_STYLES[index % OPTION_STYLES.length] ?? OPTION_STYLES[0];
}

function percent(part: number, whole: number): number {
  return whole ? Math.round((part / whole) * 100) : 0;
}

/** Each question with its right answer, how many got it, and (for a member) their pick. */
export function ReviewList({ review, showMine }: { review: ReviewQuestion[]; showMine: boolean }) {
  return (
    <ol className="flex flex-col gap-3">
      {review.map((question, index) => (
        <li key={question.questionId} className="flex flex-col gap-1.5 border-t border-line pt-3">
          <p className="text-body font-semibold text-text">
            {index + 1}. {question.prompt}
          </p>
          <p className="text-small text-text-2">
            {question.correctCount} of {question.answered} got it right (
            {percent(question.correctCount, question.answered)}%)
          </p>
          <ul className="flex flex-col gap-1">
            {question.options.map((option, i) => {
              const right = i === question.correctIndex;
              const mine = showMine && question.myChoice === i;
              return (
                <li
                  key={i}
                  className={cn(
                    "flex items-center gap-2 rounded-input px-2 py-1 text-small",
                    right ? "bg-success/10 font-semibold text-text" : "text-text-2",
                    mine && !right && "bg-error/10 text-text",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-5 shrink-0 place-items-center rounded text-label font-bold",
                      styleFor(i).tile,
                    )}
                  >
                    {styleFor(i).letter}
                  </span>
                  <span className="min-w-0 flex-1">{option}</span>
                  <span className="text-text-2">{question.counts[i] ?? 0}</span>
                  {right && <Check size={14} className="text-success" aria-label="Right answer" />}
                  {mine && (
                    <span className="text-label font-semibold uppercase">
                      {right ? "Your answer" : "You picked"}
                    </span>
                  )}
                  {mine && !right && <X size={14} className="text-error" aria-hidden />}
                </li>
              );
            })}
          </ul>
          {showMine && question.myChoice === null && (
            <p className="text-small text-text-2">You didn't answer this one.</p>
          )}
        </li>
      ))}
    </ol>
  );
}

/** A spreadsheet of everyone's result, and the people at the session who didn't play. */
function downloadResults(report: QuizReport) {
  downloadCsv(
    `quiz-${slug(report.title)}-${fileDate()}.csv`,
    ["Place", "Name", "Result", "Right answers", "Answered", "Questions", "Points"],
    [
      ...report.people.map((person) => [
        person.rank,
        person.displayName,
        person.passed ? "Passed" : "Missed",
        person.correct,
        person.answered,
        report.questions,
        person.points,
      ]),
      ...report.didNotPlay.map((person) => [
        "",
        person.displayName,
        "Did not play",
        0,
        0,
        report.questions,
        0,
      ]),
    ],
  );
}

function escape(text: string | number): string {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Opens the whole report on a clean page and the print dialog, where it can be printed
 * or saved as a PDF. */
function printReport(report: QuizReport) {
  const rows = report.people
    .map(
      (p) =>
        `<tr><td>${p.rank}</td><td>${escape(p.displayName)}</td><td class="${
          p.passed ? "pass" : "miss"
        }">${p.passed ? "Passed" : "Missed"}</td><td>${p.correct} of ${report.questions}</td><td>${p.points}</td></tr>`,
    )
    .join("");
  const absent = report.didNotPlay.map((p) => escape(p.displayName)).join(", ");
  const review = report.review
    .map(
      (q, n) =>
        `<li><p class="q">${n + 1}. ${escape(q.prompt)}</p><p class="small">${q.correctCount} of ${
          q.answered
        } got it right (${percent(q.correctCount, q.answered)}%)</p><ul>${q.options
          .map(
            (o, i) =>
              `<li class="${i === q.correctIndex ? "right" : ""}">${
                styleFor(i).letter
              }. ${escape(o)} <span class="small">(${q.counts[i] ?? 0})</span>${
                i === q.correctIndex ? " ✓" : ""
              }</li>`,
          )
          .join("")}</ul></li>`,
    )
    .join("");

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Quiz report: ${escape(
    report.title,
  )}</title><style>
body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:#10231a;margin:32px;max-width:760px}
h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:28px 0 8px;color:#1f4030}
.small{color:#5b6b62;font-size:12px;margin:2px 0}.summary{display:flex;gap:24px;margin:16px 0}
.summary div{border:1px solid #d9e0da;border-radius:8px;padding:8px 14px}.summary b{display:block;font-size:20px}
table{border-collapse:collapse;width:100%;font-size:13px}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #e5eae6}
th{background:#f2f5f2}.pass{color:#1f7a45;font-weight:600}.miss{color:#b3541e;font-weight:600}
ol{padding-left:0;list-style:none}ol>li{break-inside:avoid;margin-bottom:14px}.q{font-weight:600;margin:0}
ul{margin:4px 0;padding-left:18px;font-size:13px}.right{font-weight:600;color:#1f7a45}
</style></head><body>
<h1>${escape(report.title)}</h1>
<p class="small">Quiz report · ${escape(new Date().toLocaleString())} · A pass is ${report.passMark} or more right out of ${report.questions}</p>
<div class="summary"><div><b>${report.attempted}</b>attempted</div><div><b>${report.passed}</b>passed</div><div><b>${
    report.attempted - report.passed
  }</b>missed</div><div><b>${report.didNotPlay.length}</b>didn't play</div></div>
<h2>Results</h2>
${
  report.people.length
    ? `<table><thead><tr><th>Place</th><th>Name</th><th>Result</th><th>Right</th><th>Points</th></tr></thead><tbody>${rows}</tbody></table>`
    : '<p class="small">Nobody answered.</p>'
}
${absent ? `<h2>At the session but didn't play</h2><p>${absent}</p>` : ""}
<h2>Review</h2><ol>${review}</ol>
<script>window.onload=function(){window.print()}</script>
</body></html>`;

  const page = window.open("", "_blank");
  if (!page) return false;
  page.document.open();
  page.document.write(html);
  page.document.close();
  return true;
}

/** Leaders: looking back on one quiz, with downloads. */
export function QuizReportPanel({ quizId }: { quizId: string }) {
  const report = useQuizReport(quizId);
  const [blocked, setBlocked] = useState(false);
  const data = report.data;

  if (report.isPending) return <p className="text-small text-text-2">Loading the report…</p>;
  if (report.isError || !data) {
    return <p className="text-small text-error">{report.error?.message}</p>;
  }
  if (data.questions === 0) {
    return <p className="text-small text-text-2">This quiz hasn't been played yet.</p>;
  }

  const missed = data.attempted - data.passed;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardEyebrow>
          {data.attempted} attempted · {data.passed} passed · {missed} missed
          {data.didNotPlay.length > 0 && ` · ${data.didNotPlay.length} didn't play`}
        </CardEyebrow>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => downloadResults(data)}>
            <Download size={14} aria-hidden /> Spreadsheet
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setBlocked(!printReport(data))}>
            <Printer size={14} aria-hidden /> Print or PDF
          </Button>
        </div>
      </div>
      {blocked && (
        <p className="text-small text-error">
          Your browser blocked the report window. Allow pop-ups for Emmaus and try again.
        </p>
      )}
      <p className="text-small text-text-2">
        A pass is {data.passMark} or more right out of {data.questions}.
      </p>

      {data.people.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {data.people.map((person) => (
            <li key={person.profileId} className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2 text-small">
                <span className="w-6 text-text-2">{person.rank}.</span>
                <span className="truncate font-semibold text-text">{person.displayName}</span>
              </span>
              <span className="flex shrink-0 items-center gap-2 text-small text-text-2">
                {person.correct} of {data.questions}
                <Badge tone={person.passed ? "success" : "warning"}>
                  {person.passed ? "Passed" : "Missed"}
                </Badge>
              </span>
            </li>
          ))}
        </ul>
      )}

      {data.didNotPlay.length > 0 && (
        <p className="text-small text-text-2">
          <span className="font-semibold text-text">At the session but didn't play: </span>
          {data.didNotPlay.map((person) => person.displayName).join(", ")}
        </p>
      )}

      <details>
        <summary className="cursor-pointer text-small font-semibold text-text">
          Review the questions
        </summary>
        <div className="mt-2">
          <ReviewList review={data.review} showMine={false} />
        </div>
      </details>
    </div>
  );
}

/** Members: after the celebration, their own result and a look back at each answer. */
export function MyQuizReview({ quizId }: { quizId: string }) {
  const [open, setOpen] = useState(false);
  const report = useQuizReport(quizId, open);
  const data = report.data;

  return (
    <Card className="flex flex-col gap-3">
      <Button size="sm" variant="secondary" onClick={() => setOpen((value) => !value)}>
        {open ? "Hide the review" : "Review my answers"}
      </Button>
      {open && report.isPending && <p className="text-small text-text-2">Loading…</p>}
      {open && report.isError && <p className="text-small text-error">{report.error.message}</p>}
      {open && data && (
        <>
          {data.me ? (
            <p className="text-body font-semibold text-text">
              {data.me.passed ? "You passed" : "You missed it this time"}: {data.me.correct} of{" "}
              {data.questions} right
            </p>
          ) : (
            <p className="text-small text-text-2">You didn't answer any questions.</p>
          )}
          <ReviewList review={data.review} showMine />
        </>
      )}
    </Card>
  );
}
