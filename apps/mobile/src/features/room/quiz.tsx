import type { RealtimeMessage } from "@emmaus/shared";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Body, Button, Card, LoadingState } from "@/components/ui";
import { Problem } from "@/features/manage/parts";
import {
  useCloseQuiz,
  useOpenQuestion,
  useQuestionProgress,
  useSessionQuizzes,
  useSubmitAnswer,
} from "@/features/quiz/api";
import { CountdownRing, optionStyle, useSecondsLeft } from "@/features/quiz/game";
import { QuizBuilder, ReadyMade } from "@/features/quiz/quiz-setup";
import {
  Celebration,
  MyQuizReview,
  Prompt,
  QuestionResultsView,
  QuizLabel,
  QuizReportPanel,
} from "@/features/quiz/results";
import { errorMessage } from "@/lib/api-client";
import { fonts, radius, useTheme } from "@/lib/theme";
import { canLead, useRoomMessages } from "./messages";

type OpenQuestion = Extract<RealtimeMessage, { type: "quiz.question" }>;

type PlayStage =
  | { kind: "idle" }
  | { kind: "question"; question: OpenQuestion; startedAt: number }
  | { kind: "reveal"; questionId: string }
  | { kind: "final"; quizId: string };

/**
 * A member's side of the quiz: the question appears when the leader opens it, they tap an
 * answer before time runs out, then see the right one and the top five, and at the end the
 * podium. The server times and scores every answer.
 */
export function QuizPlay() {
  const t = useTheme();
  const [stage, setStage] = useState<PlayStage>({ kind: "idle" });
  const [chosen, setChosen] = useState<number>();
  const answer = useSubmitAnswer();

  useRoomMessages((message, sender) => {
    if (!canLead(sender)) return;
    if (message.type === "quiz.question") {
      setStage({ kind: "question", question: message, startedAt: Date.now() });
      setChosen(undefined);
      answer.reset();
    }
    if (message.type === "quiz.reveal") {
      setStage({ kind: "reveal", questionId: message.questionId });
    }
    if (message.type === "quiz.results") setStage({ kind: "final", quizId: message.quizId });
  });

  const question = stage.kind === "question" ? stage.question : undefined;
  const { left, fraction } = useSecondsLeft(
    stage.kind === "question" ? stage.startedAt : undefined,
    question?.timeLimitSeconds,
  );

  if (stage.kind === "reveal") {
    return <QuestionResultsView key={stage.questionId} questionId={stage.questionId} />;
  }
  if (stage.kind === "final") {
    return (
      <>
        <Celebration quizId={stage.quizId} />
        <MyQuizReview quizId={stage.quizId} />
      </>
    );
  }
  if (!question) {
    return <Body muted>When the leader starts a quiz, the question appears here.</Body>;
  }

  const locked = chosen !== undefined || left === 0;
  function choose(index: number) {
    if (locked || !question) return;
    setChosen(index);
    answer.mutate(
      { questionId: question.questionId, choiceIndex: index },
      // It did not count, so they may choose again while there is time.
      { onError: () => setChosen(undefined) },
    );
  }

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <View style={styles.flex}>
          <QuizLabel>Quiz</QuizLabel>
          <Prompt>{question.prompt}</Prompt>
        </View>
        <CountdownRing left={left} fraction={fraction} />
      </View>
      {question.options.map((option, index) => {
        const { letter, tile, ink } = optionStyle(index);
        const picked = chosen === index;
        return (
          <Pressable
            key={index}
            accessibilityRole="button"
            accessibilityLabel={`${letter}. ${option}`}
            accessibilityState={{ selected: picked, disabled: locked }}
            disabled={locked}
            onPress={() => choose(index)}
            style={({ pressed }) => [
              styles.answer,
              {
                backgroundColor: tile,
                borderColor: picked ? t.text : tile,
                opacity: locked && !picked ? 0.4 : pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text style={[styles.letter, { color: ink }]}>{letter}</Text>
            <Text style={[styles.answerText, { color: ink }]}>{option}</Text>
          </Pressable>
        );
      })}
      <View accessibilityLiveRegion="polite">
        <Body muted style={styles.center}>
          {answer.isError
            ? errorMessage(answer.error)
            : chosen !== undefined
              ? answer.isSuccess
                ? "Answer locked in. The result shows when time is up."
                : "Sending your answer…"
              : left === 0
                ? "Time is up."
                : "Faster right answers score more points."}
        </Body>
      </View>
    </Card>
  );
}

type HostStage =
  | { kind: "pick" }
  | { kind: "write" }
  | { kind: "ready-made" }
  | { kind: "lobby"; quizId: string }
  | { kind: "question"; quizId: string; questionId: string; startedAt: number }
  | { kind: "reveal"; quizId: string; questionId: string }
  | { kind: "final"; quizId: string };

/**
 * The leader's side: pick a quiz, then for each question show it with the clock running,
 * show the answer and the top five once time is up, and finish with the podium.
 */
export function QuizHost({ sessionId }: { sessionId: string }) {
  const quizzes = useSessionQuizzes(sessionId);
  const open = useOpenQuestion();
  const close = useCloseQuiz();
  const { broadcast } = useRoomMessages();
  const [stage, setStage] = useState<HostStage>({ kind: "pick" });
  const [notSent, setNotSent] = useState<Error>();

  const quiz = "quizId" in stage ? quizzes.data?.find((q) => q.id === stage.quizId) : undefined;
  const current =
    stage.kind === "question" ? quiz?.questions.find((q) => q.id === stage.questionId) : undefined;
  const { left, fraction } = useSecondsLeft(
    stage.kind === "question" ? stage.startedAt : undefined,
    current?.timeLimitSeconds,
  );
  const progress = useQuestionProgress(stage.kind === "question" ? stage.questionId : undefined);
  const pick = () => setStage({ kind: "pick" });

  /** Sends to the room; says so when it did not leave this phone. */
  function tell(message: RealtimeMessage) {
    setNotSent(undefined);
    broadcast(message).catch(() =>
      setNotSent(new Error("The room did not get that. Check your internet connection.")),
    );
  }

  if (quizzes.isPending) return <LoadingState />;
  if (stage.kind === "write") return <QuizBuilder sessionId={sessionId} onDone={pick} />;
  if (stage.kind === "ready-made") return <ReadyMade sessionId={sessionId} onDone={pick} />;

  if (stage.kind === "pick" || !quiz) {
    const ready = quizzes.data?.filter((q) => q.status !== "closed") ?? [];
    return (
      <Card style={styles.card}>
        <QuizLabel>Run a quiz</QuizLabel>
        <Problem errors={[quizzes.error]} />
        {quizzes.isSuccess && !ready.length ? (
          <Body muted>No quizzes ready yet. Write one, or pick a ready-made Bible quiz.</Body>
        ) : null}
        {ready.map((q) => (
          <Button
            key={q.id}
            label={`${q.title} (${q.questions.length})`}
            size="sm"
            accessibilityHint={`${q.questions.length} questions`}
            onPress={() => setStage({ kind: "lobby", quizId: q.id })}
          />
        ))}
        <View style={styles.row}>
          <Button
            label="Write a new quiz"
            size="sm"
            variant="secondary"
            onPress={() => setStage({ kind: "write" })}
          />
          <Button
            label="Ready-made quizzes"
            size="sm"
            variant="secondary"
            onPress={() => setStage({ kind: "ready-made" })}
          />
        </View>
      </Card>
    );
  }

  if (stage.kind === "final") {
    return (
      <>
        <Celebration quizId={quiz.id} />
        <Card style={styles.card}>
          <QuizReportPanel quizId={quiz.id} />
        </Card>
        <Problem errors={[notSent]} />
        <Button label="Back to quizzes" size="sm" variant="ghost" onPress={pick} />
      </>
    );
  }

  const next = quiz.questions.find((q) => !q.openedAt);
  const problem = <Problem errors={[open.error, close.error, notSent]} />;

  function showNext() {
    if (!next || !quiz) return;
    open.mutate(next.id, {
      onSuccess: () => {
        tell({
          type: "quiz.question",
          questionId: next.id,
          prompt: next.prompt,
          options: next.options,
          timeLimitSeconds: next.timeLimitSeconds,
        });
        setStage({
          kind: "question",
          quizId: quiz.id,
          questionId: next.id,
          startedAt: Date.now(),
        });
      },
    });
  }

  function finish() {
    if (!quiz) return;
    close.mutate(quiz.id, {
      onSuccess: () => {
        tell({ type: "quiz.results", quizId: quiz.id });
        setStage({ kind: "final", quizId: quiz.id });
      },
    });
  }

  if (stage.kind === "question" && current) {
    const timeUp = left === 0;
    return (
      <Card style={styles.card}>
        <View style={styles.head}>
          <View style={styles.flex}>
            <QuizLabel>
              {`${quiz.title} · question ${current.position + 1} of ${quiz.questions.length}`}
            </QuizLabel>
            <Prompt>{current.prompt}</Prompt>
          </View>
          <CountdownRing left={left} fraction={fraction} />
        </View>
        {current.options.map((option, index) => {
          const { letter, tile, ink } = optionStyle(index);
          const right = index === current.correctIndex;
          return (
            <View
              key={index}
              style={[
                styles.answer,
                { backgroundColor: tile, borderColor: tile, opacity: right ? 1 : 0.6 },
              ]}
            >
              <Text style={[styles.letter, { color: ink }]}>{letter}</Text>
              <Text style={[styles.answerText, { color: ink }]}>
                {option}
                {right ? " (answer)" : ""}
              </Text>
            </View>
          );
        })}
        <Body muted>{progress.data?.answered ?? 0} answered so far</Body>
        <Button
          label={timeUp ? "Show the answer and scores" : `Answers close in ${left}s`}
          disabled={!timeUp}
          onPress={() => {
            tell({ type: "quiz.reveal", quizId: quiz.id, questionId: current.id });
            setStage({ kind: "reveal", quizId: quiz.id, questionId: current.id });
          }}
        />
        {problem}
      </Card>
    );
  }

  return (
    <>
      {stage.kind === "reveal" ? (
        <QuestionResultsView key={stage.questionId} questionId={stage.questionId} />
      ) : (
        <Card style={styles.card}>
          <QuizLabel>{quiz.title}</QuizLabel>
          <Body muted>
            {quiz.questions.length} questions. Everyone answers on their own screen; faster right
            answers score more, and the top five show after each question.
          </Body>
        </Card>
      )}
      <View style={styles.row}>
        {next ? (
          <Button
            label={
              stage.kind === "reveal" ? "Next question" : `Show question ${next.position + 1}`
            }
            busy={open.isPending}
            onPress={showNext}
          />
        ) : null}
        <Button
          label={next ? "End quiz now" : "Finish and celebrate"}
          variant={next ? "secondary" : "primary"}
          busy={close.isPending}
          onPress={finish}
        />
      </View>
      {stage.kind === "lobby" ? (
        <Button label="Choose another quiz" size="sm" variant="ghost" onPress={pick} />
      ) : null}
      {problem}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 4 },
  card: { padding: 16, gap: 12 },
  head: { flexDirection: "row", gap: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  answer: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderWidth: 3,
    borderRadius: radius.input,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  letter: { fontFamily: fonts.uiBold, fontSize: 17 },
  answerText: { flex: 1, fontFamily: fonts.uiSemibold, fontSize: 16, lineHeight: 22 },
  center: { textAlign: "center" },
});
