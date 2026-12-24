import { Plus, Sparkles, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Select } from "@/components/form";
import { Badge, Body, Button, Card, EmptyState, Message, TextField } from "@/components/ui";
import { Line, Loaded, Problem, Section } from "@/features/manage/parts";
import { errorMessage } from "@/lib/api-client";
import { useTheme } from "@/lib/theme";
import {
  QUIZ_STATUS_LABELS,
  useAddTemplate,
  useCreateQuiz,
  useQuizTemplates,
  useSessionQuizzes,
} from "./api";
import { QuizLabel, QuizReportPanel } from "./results";

/** The quizzes prepared for one session, on the leader's session page. */
export function SessionQuizzes({ sessionId }: { sessionId: string }) {
  const quizzes = useSessionQuizzes(sessionId);
  const [adding, setAdding] = useState<"write" | "ready-made">();
  const [reportFor, setReportFor] = useState<string>();
  const done = () => setAdding(undefined);

  return (
    <Section title="Quizzes">
      {adding === "write" ? (
        <QuizBuilder sessionId={sessionId} onDone={done} />
      ) : adding === "ready-made" ? (
        <ReadyMade sessionId={sessionId} onDone={done} />
      ) : (
        <View style={styles.row}>
          <Button
            label="Write a quiz"
            icon={Plus}
            size="sm"
            variant="secondary"
            onPress={() => setAdding("write")}
          />
          <Button
            label="Ready-made"
            icon={Sparkles}
            size="sm"
            variant="secondary"
            onPress={() => setAdding("ready-made")}
          />
        </View>
      )}
      <Loaded query={quizzes}>
        {(all) =>
          all.length ? (
            <>
              {all.map((quiz) => (
                <Card key={quiz.id} style={styles.card}>
                  <Line
                    title={quiz.title}
                    detail={`${quiz.questions.length} question${
                      quiz.questions.length === 1 ? "" : "s"
                    }`}
                    last
                  >
                    <Badge label={QUIZ_STATUS_LABELS[quiz.status]} />
                    {quiz.status !== "draft" ? (
                      <Button
                        label={reportFor === quiz.id ? "Hide report" : "Report"}
                        size="sm"
                        variant="ghost"
                        accessibilityHint={quiz.title}
                        onPress={() => setReportFor(reportFor === quiz.id ? undefined : quiz.id)}
                      />
                    ) : null}
                  </Line>
                  {reportFor === quiz.id ? <QuizReportPanel quizId={quiz.id} /> : null}
                </Card>
              ))}
            </>
          ) : adding ? null : (
            <EmptyState
              title="No quizzes yet"
              message={
                "Write a few questions, or add a ready-made Bible quiz, then run it live " +
                "from the room."
              }
            />
          )
        }
      </Loaded>
    </Section>
  );
}

/** The ready-made Bible quizzes: add one to this session, then run it. */
export function ReadyMade({ sessionId, onDone }: { sessionId: string; onDone: () => void }) {
  const templates = useQuizTemplates();
  const add = useAddTemplate(sessionId);
  return (
    <Card style={styles.card}>
      <QuizLabel>Ready-made quizzes</QuizLabel>
      <Body muted>
        Bible quizzes with the questions already written. Add one, then run it from the room.
      </Body>
      <Loaded query={templates}>
        {(all) => (
          <>
            {all.map((template, i) => (
              <Line
                key={template.id}
                title={template.title}
                detail={template.description}
                last={i === all.length - 1}
              >
                <Button
                  label="Add"
                  size="sm"
                  variant="secondary"
                  disabled={add.isPending}
                  accessibilityHint={template.title}
                  onPress={() => add.mutate(template.id, { onSuccess: onDone })}
                />
              </Line>
            ))}
          </>
        )}
      </Loaded>
      <Problem errors={[add.error]} />
      <Button label="Back" size="sm" variant="ghost" onPress={onDone} />
    </Card>
  );
}

interface DraftQuestion {
  prompt: string;
  options: string[];
  correctIndex: number;
  timeLimitSeconds: number;
}

const MAX_QUESTIONS = 30;
const MAX_OPTIONS = 6;
const MIN_OPTIONS = 2;
const TIME_LIMITS = [10, 20, 30, 60].map((seconds) => ({
  value: String(seconds),
  label: `${seconds} seconds`,
}));

const newQuestion = (): DraftQuestion => ({
  prompt: "",
  options: ["", ""],
  correctIndex: 0,
  timeLimitSeconds: 20,
});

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
export function QuizBuilder({ sessionId, onDone }: { sessionId: string; onDone: () => void }) {
  const create = useCreateQuiz();
  const [title, setTitle] = useState("");
  const [questions, setQuestions] = useState<DraftQuestion[]>([newQuestion()]);
  const [problem, setProblem] = useState<string>();

  function save() {
    const found = findProblem(title, questions);
    setProblem(found);
    if (found) return;
    create.mutate(
      {
        sessionId,
        title: title.trim(),
        questions: questions.map((question) => ({
          ...question,
          prompt: question.prompt.trim(),
          options: question.options.map((option) => option.trim()),
        })),
      },
      { onSuccess: onDone },
    );
  }

  return (
    <View style={styles.stack}>
      <Card style={styles.card}>
        <TextField
          label="Quiz title"
          input={{
            value: title,
            onChangeText: setTitle,
            maxLength: 120,
            placeholder: "The road to Emmaus",
          }}
        />
      </Card>
      {questions.map((question, index) => (
        <QuestionEditor
          key={index}
          number={index + 1}
          question={question}
          onChange={(next) => setQuestions((all) => all.map((q, i) => (i === index ? next : q)))}
          onRemove={
            questions.length > 1
              ? () => setQuestions((all) => all.filter((_, i) => i !== index))
              : undefined
          }
        />
      ))}
      {questions.length < MAX_QUESTIONS ? (
        <Button
          label="Add a question"
          icon={Plus}
          size="sm"
          variant="secondary"
          onPress={() => setQuestions((all) => [...all, newQuestion()])}
        />
      ) : null}
      <Message text={problem ?? (create.isError ? errorMessage(create.error) : undefined)} />
      <Button label="Save quiz" busy={create.isPending} onPress={save} />
      <Button label="Back" size="sm" variant="ghost" onPress={onDone} />
    </View>
  );
}

/** One question: what is asked, 2 to 6 answers and which one is right. */
function QuestionEditor({
  number,
  question,
  onChange,
  onRemove,
}: {
  number: number;
  question: DraftQuestion;
  onChange: (next: DraftQuestion) => void;
  onRemove?: () => void;
}) {
  const t = useTheme();
  const { options, correctIndex } = question;

  function removeOption(index: number) {
    // Keep the "correct" mark on the same answer after the list shifts.
    const next =
      correctIndex === index ? 0 : correctIndex > index ? correctIndex - 1 : correctIndex;
    onChange({
      ...question,
      options: options.filter((_, i) => i !== index),
      correctIndex: next,
    });
  }

  return (
    <Card style={styles.card}>
      <QuizLabel>{`Question ${number}`}</QuizLabel>
      <TextField
        label="Question"
        input={{
          value: question.prompt,
          onChangeText: (prompt) => onChange({ ...question, prompt }),
          maxLength: 280,
          placeholder: "Where were the two disciples walking to?",
        }}
      />
      <Body muted>Tap the circle beside the right answer.</Body>
      {options.map((option, index) => {
        const right = correctIndex === index;
        return (
          <View key={index} style={styles.answer}>
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: right }}
              accessibilityLabel={`Answer ${index + 1} is correct`}
              hitSlop={10}
              onPress={() => onChange({ ...question, correctIndex: index })}
              style={[styles.radio, { borderColor: right ? t.action : t.text2 }]}
            >
              {right ? <View style={[styles.dot, { backgroundColor: t.action }]} /> : null}
            </Pressable>
            <View style={styles.flex}>
              <TextField
                label={`Answer ${index + 1}`}
                input={{
                  value: option,
                  maxLength: 120,
                  onChangeText: (value) =>
                    onChange({
                      ...question,
                      options: options.map((o, i) => (i === index ? value : o)),
                    }),
                }}
              />
            </View>
            {options.length > MIN_OPTIONS ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove answer ${index + 1}`}
                hitSlop={6}
                onPress={() => removeOption(index)}
                style={styles.remove}
              >
                <Trash2 color={t.text2} size={18} />
              </Pressable>
            ) : null}
          </View>
        );
      })}
      {options.length < MAX_OPTIONS ? (
        <Button
          label="Add an answer"
          icon={Plus}
          size="sm"
          variant="ghost"
          onPress={() => onChange({ ...question, options: [...options, ""] })}
        />
      ) : null}
      <Select
        label="Time to answer"
        value={String(question.timeLimitSeconds)}
        options={TIME_LIMITS}
        onChange={(seconds) => onChange({ ...question, timeLimitSeconds: Number(seconds) })}
      />
      {onRemove ? (
        <Button label="Remove question" size="sm" variant="ghost" onPress={onRemove} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  card: { padding: 16, gap: 12 },
  answer: { flexDirection: "row", alignItems: "flex-end", gap: 12 },
  flex: { flex: 1 },
  radio: {
    width: 24,
    height: 24,
    marginBottom: 12,
    borderWidth: 2,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { width: 12, height: 12, borderRadius: 6 },
  remove: { width: 36, height: 48, alignItems: "center", justifyContent: "center" },
});
