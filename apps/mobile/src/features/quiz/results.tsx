import type { QuizReport, ReviewQuestion } from "@emmaus/shared";
import { Check, Flame, X } from "lucide-react-native";
import { useState } from "react";
import { Share, StyleSheet, Text, View } from "react-native";
import { Badge, Body, Button, Card, ErrorState, LoadingState, TextLink } from "@/components/ui";
import { useMe } from "@/features/church/api";
import { errorMessage } from "@/lib/api-client";
import { fonts, radius, useTheme } from "@/lib/theme";
import { useQuestionResults, useQuizReport, useStandings } from "./api";
import { Confetti, Letter, optionStyle, ordinal, Podium, RankBoard } from "./game";

const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

/** A small heading inside a quiz card. */
export function QuizLabel({ children }: { children: string }) {
  const t = useTheme();
  return <Text style={[styles.label, { color: t.text2 }]}>{children}</Text>;
}

/** The question itself, in the brand's heading type. */
export function Prompt({ children }: { children: string }) {
  const t = useTheme();
  return <Text style={[styles.prompt, { color: t.text }]}>{children}</Text>;
}

/**
 * After a question's time is up: whether you got it (and the points), the right answer,
 * how many picked each option, and the top five with who moved up.
 */
export function QuestionResultsView({ questionId }: { questionId: string }) {
  const t = useTheme();
  const results = useQuestionResults(questionId);
  const me = useMe().data;
  const data = results.data;
  if (results.isPending) return <LoadingState label="Counting answers…" />;
  if (!data) {
    return (
      <ErrorState message={errorMessage(results.error)} onRetry={() => void results.refetch()} />
    );
  }
  const total = Math.max(
    1,
    data.counts.reduce((sum, count) => sum + count, 0),
  );
  const mine = data.me;

  return (
    <View style={styles.stack}>
      {mine ? (
        <Card style={[styles.mine, mine.correct && { borderColor: t.success }]}>
          <View style={[styles.mark, { backgroundColor: mine.correct ? "#1f7a45" : t.chip }]}>
            {mine.correct ? <Check color="#ffffff" size={22} /> : <X color={t.text2} size={22} />}
          </View>
          <View style={styles.flex}>
            <Prompt>
              {mine.correct
                ? `Correct! +${mine.points.toLocaleString()}`
                : mine.answered
                  ? "Not this time"
                  : "No answer this time"}
            </Prompt>
            <Text style={[styles.small, { color: t.text2 }]}>
              {mine.rank ? `You are ${ordinal(mine.rank)} with ` : "You have "}
              {mine.totalPoints.toLocaleString()} points
            </Text>
            {mine.streak >= 2 ? (
              <View style={styles.streak}>
                <Flame color={t.warning} size={14} />
                <Text style={[styles.small, styles.bold, { color: t.text }]}>
                  {mine.streak} in a row
                </Text>
              </View>
            ) : null}
          </View>
        </Card>
      ) : null}

      <Card style={styles.card}>
        <QuizLabel>
          {`Question ${data.position + 1} of ${data.totalQuestions} · ${data.answered} answered`}
        </QuizLabel>
        <Prompt>{data.prompt}</Prompt>
        {data.options.map((option, index) => {
          const right = index === data.correctIndex;
          const count = data.counts[index] ?? 0;
          return (
            <View
              key={index}
              accessible
              accessibilityLabel={`${option}, ${people(count)}${right ? ", right answer" : ""}`}
              style={styles.option}
            >
              <View style={styles.optionRow}>
                <Letter index={index} />
                <Text
                  style={[
                    styles.optionText,
                    { color: right ? t.text : t.text2 },
                    right && styles.bold,
                  ]}
                >
                  {option}
                </Text>
                {right ? <Check color={t.success} size={18} /> : null}
                <Text style={[styles.small, { color: t.text2 }]}>{count}</Text>
              </View>
              <View style={[styles.track, { backgroundColor: t.panel }]}>
                <View
                  style={[
                    styles.bar,
                    {
                      width: `${Math.round((count / total) * 100)}%`,
                      backgroundColor: right ? optionStyle(index).tile : t.text2,
                    },
                  ]}
                />
              </View>
            </View>
          );
        })}
      </Card>

      <Card style={styles.card}>
        <QuizLabel>{data.isLast ? "Final scores" : "Top five so far"}</QuizLabel>
        <RankBoard entries={data.leaderboard} meId={me?.id} />
      </Card>
    </View>
  );
}

/** The end of the quiz: confetti, the podium, the top ten and your own place. */
export function Celebration({ quizId }: { quizId: string }) {
  const t = useTheme();
  const standings = useStandings(quizId);
  const me = useMe().data;
  const data = standings.data;
  if (standings.isPending) return <LoadingState label="Adding up the scores…" />;
  if (!data) {
    return (
      <ErrorState
        message={errorMessage(standings.error)}
        onRetry={() => void standings.refetch()}
      />
    );
  }
  const winner = data.leaderboard[0];
  return (
    <Card style={[styles.card, styles.clip]}>
      <View style={styles.headline}>
        <QuizLabel>Quiz finished</QuizLabel>
        <Text accessibilityRole="header" style={[styles.winner, { color: t.text }]}>
          {winner ? `${winner.displayName} wins!` : "Well done, everyone"}
        </Text>
        <Text style={[styles.small, { color: t.text2 }]}>
          {people(data.players)} played {data.questions}{" "}
          {data.questions === 1 ? "question" : "questions"}
        </Text>
      </View>
      {winner ? <Podium entries={data.leaderboard} /> : null}
      {data.me ? (
        <Text style={[styles.place, { color: t.text, backgroundColor: t.chip }]}>
          You finished {ordinal(data.me.rank)} with {data.me.points.toLocaleString()} points (
          {data.me.correct} right)
        </Text>
      ) : null}
      {data.leaderboard.length > 3 ? (
        <RankBoard entries={data.leaderboard.slice(3)} meId={me?.id} />
      ) : null}
      {data.players > 0 ? <Confetti /> : null}
    </Card>
  );
}

/** Each question with its right answer, how many got it, and (for a member) their pick. */
function ReviewList({ review, showMine }: { review: ReviewQuestion[]; showMine: boolean }) {
  const t = useTheme();
  return (
    <>
      {review.map((question, index) => (
        <View key={question.questionId} style={[styles.reviewed, { borderTopColor: t.line }]}>
          <Text style={[styles.optionText, styles.bold, { color: t.text }]}>
            {index + 1}. {question.prompt}
          </Text>
          <Text style={[styles.small, { color: t.text2 }]}>
            {question.correctCount} of {question.answered} got it right (
            {percent(question.correctCount, question.answered)}%)
          </Text>
          {question.options.map((option, i) => {
            const right = i === question.correctIndex;
            const mine = showMine && question.myChoice === i;
            const note = mine ? (right ? "Your answer" : "You picked") : "";
            return (
              <View key={i} style={[styles.optionRow, right && { backgroundColor: t.chip }]}>
                <Letter index={i} />
                <Text
                  style={[
                    styles.optionText,
                    { color: right || mine ? t.text : t.text2 },
                    right && styles.bold,
                  ]}
                >
                  {option}
                  {note ? ` (${note.toLowerCase()})` : ""}
                </Text>
                {right ? <Check color={t.success} size={16} /> : null}
                {mine && !right ? <X color={t.error} size={16} /> : null}
                <Text style={[styles.small, { color: t.text2 }]}>{question.counts[i] ?? 0}</Text>
              </View>
            );
          })}
          {showMine && question.myChoice === null ? (
            <Text style={[styles.small, { color: t.text2 }]}>You didn't answer this one.</Text>
          ) : null}
        </View>
      ))}
    </>
  );
}

/** The results as plain text, to send on or keep. */
function asText(report: QuizReport): string {
  const lines = report.people.map(
    (person) =>
      `${person.rank}. ${person.displayName}: ${person.correct} of ${report.questions}, ` +
      `${person.points} points (${person.passed ? "passed" : "missed"})`,
  );
  const absent = report.didNotPlay.map((person) => person.displayName).join(", ");
  return [
    `Quiz results: ${report.title}`,
    `${report.attempted} attempted, ${report.passed} passed`,
    ...lines,
    ...(absent ? [`Didn't play: ${absent}`] : []),
  ].join("\n");
}

/** Leaders: looking back on one quiz. */
export function QuizReportPanel({ quizId }: { quizId: string }) {
  const t = useTheme();
  const report = useQuizReport(quizId);
  const [review, setReview] = useState(false);
  const data = report.data;
  if (report.isPending) return <LoadingState label="Loading the report…" />;
  if (!data) {
    return (
      <ErrorState message={errorMessage(report.error)} onRetry={() => void report.refetch()} />
    );
  }
  if (data.questions === 0) return <Body muted>This quiz hasn't been played yet.</Body>;

  return (
    <View style={styles.stack}>
      <QuizLabel>
        {`${data.attempted} attempted · ${data.passed} passed · ` +
          `${data.attempted - data.passed} missed` +
          (data.didNotPlay.length ? ` · ${data.didNotPlay.length} didn't play` : "")}
      </QuizLabel>
      <Text style={[styles.small, { color: t.text2 }]}>
        A pass is {data.passMark} or more right out of {data.questions}.
      </Text>
      {data.people.map((person) => (
        <View key={person.profileId} style={styles.person}>
          <Text style={[styles.optionText, { color: t.text }]}>
            {person.rank}. {person.displayName}
          </Text>
          <Text style={[styles.small, { color: t.text2 }]}>
            {person.correct} of {data.questions}
          </Text>
          <Badge
            tone={person.passed ? "neutral" : "warning"}
            label={person.passed ? "Passed" : "Missed"}
          />
        </View>
      ))}
      {data.didNotPlay.length ? (
        <Text style={[styles.small, { color: t.text2 }]}>
          At the session but didn't play:{" "}
          {data.didNotPlay.map((person) => person.displayName).join(", ")}
        </Text>
      ) : null}
      <Button
        label="Share the results"
        size="sm"
        variant="secondary"
        onPress={() => void Share.share({ message: asText(data) }).catch(() => undefined)}
      />
      <TextLink
        label={review ? "Hide the questions" : "Review the questions"}
        onPress={() => setReview(!review)}
      />
      {review ? <ReviewList review={data.review} showMine={false} /> : null}
    </View>
  );
}

/** Members: after the celebration, their own result and a look back at each answer. */
export function MyQuizReview({ quizId }: { quizId: string }) {
  const [open, setOpen] = useState(false);
  const report = useQuizReport(quizId, open);
  const data = report.data;
  return (
    <Card style={styles.card}>
      <Button
        label={open ? "Hide the review" : "Review my answers"}
        size="sm"
        variant="secondary"
        onPress={() => setOpen(!open)}
      />
      {open && report.isPending ? <LoadingState /> : null}
      {open && report.isError ? (
        <ErrorState message={errorMessage(report.error)} onRetry={() => void report.refetch()} />
      ) : null}
      {open && data ? (
        <>
          <Body>
            {data.me
              ? `${data.me.passed ? "You passed" : "You missed it this time"}: ` +
                `${data.me.correct} of ${data.questions} right`
              : "You didn't answer any questions."}
          </Body>
          <ReviewList review={data.review} showMine />
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  card: { padding: 16, gap: 12 },
  clip: { overflow: "hidden" },
  label: { fontFamily: fonts.uiSemibold, fontSize: 13, lineHeight: 18 },
  prompt: { fontFamily: fonts.display, fontSize: 19, lineHeight: 26 },
  small: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 },
  bold: { fontFamily: fonts.uiSemibold },
  mine: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16 },
  mark: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
  streak: { flexDirection: "row", alignItems: "center", gap: 4 },
  option: { gap: 5 },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 6,
    paddingRight: 6,
  },
  optionText: { flex: 1, fontFamily: fonts.ui, fontSize: 15, lineHeight: 21 },
  track: { height: 6, borderRadius: 3, overflow: "hidden" },
  bar: { height: 6, borderRadius: 3 },
  headline: { alignItems: "center", gap: 4 },
  winner: { fontFamily: fonts.display, fontSize: 24, lineHeight: 31, textAlign: "center" },
  place: {
    fontFamily: fonts.uiSemibold,
    fontSize: 15,
    lineHeight: 21,
    textAlign: "center",
    borderRadius: radius.input,
    overflow: "hidden",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  reviewed: { gap: 8, borderTopWidth: 1, paddingTop: 12 },
  person: { flexDirection: "row", alignItems: "center", gap: 10 },
});
