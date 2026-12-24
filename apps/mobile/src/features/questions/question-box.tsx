import type { StudyQuestion, StudyQuestionStatus } from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronUp } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { confirm } from "@/components/dialog";
import { CheckRow } from "@/components/form";
import {
  Badge,
  Body,
  Button,
  Card,
  LoadingState,
  Message,
  Segmented,
  TextField,
} from "@/components/ui";
import { useChurchSlug } from "@/features/church/church-slug";
import { useGuest, useSessionCall } from "@/features/room/guest";
import { formatTime } from "@/features/sessions/api";
import { errorMessage } from "@/lib/api-client";
import { fonts, radius, useTheme } from "@/lib/theme";

type Change =
  | { kind: "ask"; body: string; anonymous: boolean }
  | { kind: "vote"; id: string; voted: boolean }
  | { kind: "status"; id: string; status: StudyQuestionStatus }
  | { kind: "remove"; id: string };

export const questionsKey = (slug: string, sessionId: string) =>
  ["study-questions", slug, sessionId] as const;

function useQuestions(sessionId: string, onChanged?: () => void) {
  const slug = useChurchSlug();
  const queryClient = useQueryClient();
  const call = useSessionCall(sessionId);
  const list = useQuery({
    queryKey: questionsKey(slug, sessionId),
    queryFn: () => call<StudyQuestion[]>("GET", "/questions"),
    refetchInterval: 60_000,
  });
  const change = useMutation({
    mutationFn: async (input: Change): Promise<void> => {
      if (input.kind === "ask") {
        await call("POST", "/questions", { body: input.body, anonymous: input.anonymous });
      } else if (input.kind === "vote") {
        await call("PUT", `/questions/${input.id}/vote`, { voted: input.voted });
      } else if (input.kind === "status") {
        await call("PATCH", `/questions/${input.id}`, { status: input.status });
      } else {
        await call("DELETE", `/questions/${input.id}`);
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: questionsKey(slug, sessionId) });
      onChanged?.();
    },
  });
  return { list, change };
}

/**
 * Questions for whoever leads the study: ask one (with or without your name), and lift up
 * others you also want answered. Leaders mark each one answered, or hide it. `onChanged`
 * runs after each change, so the live room can tell everyone else to reload.
 */
export function QuestionBox({
  sessionId,
  isLeader,
  onChanged,
}: {
  sessionId: string;
  isLeader: boolean;
  onChanged?: () => void;
}) {
  const { list, change } = useQuestions(sessionId, onChanged);
  const [body, setBody] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [view, setView] = useState<"open" | "answered" | "hidden">("open");
  const count = (status: StudyQuestionStatus) =>
    list.data?.filter((question) => question.status === status).length ?? 0;
  const shown = list.data?.filter((question) => question.status === view) ?? [];
  const error = change.error ?? list.error;

  function ask() {
    change.mutate(
      { kind: "ask", body: body.trim(), anonymous },
      {
        onSuccess: () => {
          setBody("");
          setAnonymous(false);
          setView("open");
        },
      },
    );
  }

  return (
    <View style={styles.box}>
      <Card>
        <TextField
          label="Ask a question"
          input={{
            value: body,
            onChangeText: setBody,
            multiline: true,
            maxLength: 500,
            placeholder: "What would you like the study to answer?",
          }}
        />
        <CheckRow label="Ask without my name" checked={anonymous} onChange={setAnonymous} />
        <Button
          label="Send question"
          disabled={body.trim().length < 3}
          busy={change.isPending && change.variables.kind === "ask"}
          onPress={ask}
        />
      </Card>

      <Segmented
        value={view}
        onChange={setView}
        options={[
          { value: "open", label: `Waiting (${count("open")})` },
          { value: "answered", label: `Answered (${count("answered")})` },
          ...(isLeader && count("hidden")
            ? [{ value: "hidden" as const, label: `Hidden (${count("hidden")})` }]
            : []),
        ]}
      />

      <Message text={error ? errorMessage(error) : undefined} />
      {list.isPending ? <LoadingState label="Loading questions…" /> : null}
      {list.data && shown.length === 0 ? (
        <Body muted>
          {view === "open"
            ? "No questions waiting. Ask one above, and it stays here until it is answered."
            : "No questions here."}
        </Body>
      ) : null}
      {shown.map((question) => (
        <Row
          key={question.id}
          question={question}
          isLeader={isLeader}
          onChange={(input) => change.mutate(input)}
        />
      ))}
    </View>
  );
}

function Row({
  question,
  isLeader,
  onChange,
}: {
  question: StudyQuestion;
  isLeader: boolean;
  onChange: (change: Change) => void;
}) {
  const t = useTheme();
  const guest = useGuest();
  const { id, status, voted, votes } = question;
  const set = (next: StudyQuestionStatus) => onChange({ kind: "status", id, status: next });

  return (
    <Card style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: voted, disabled: status === "hidden" }}
        accessibilityLabel={
          voted
            ? `Take back your vote. ${votes} want this answered`
            : `I want this answered too. ${votes} so far`
        }
        disabled={status === "hidden"}
        onPress={() => onChange({ kind: "vote", id, voted: !voted })}
        style={[
          styles.vote,
          { borderColor: voted ? t.action : t.line },
          voted && { backgroundColor: t.chip },
        ]}
      >
        <ChevronUp color={voted ? t.text : t.text2} size={18} />
        <Text style={[styles.votes, { color: voted ? t.text : t.text2 }]}>{votes}</Text>
      </Pressable>
      <View style={styles.text}>
        <Body>{question.body}</Body>
        <Text style={[styles.meta, { color: t.text2 }]}>
          {question.authorName ?? "Asked without a name"} · {formatTime(question.createdAt)}
        </Text>
        {question.isMine ? <Badge label="Yours" /> : null}
        {isLeader ? (
          <View style={styles.actions}>
            {status !== "answered" ? (
              <Button
                label="Mark answered"
                size="sm"
                variant="secondary"
                onPress={() => set("answered")}
              />
            ) : null}
            {status !== "open" ? (
              <Button label="Open again" size="sm" variant="ghost" onPress={() => set("open")} />
            ) : null}
            {status !== "hidden" ? (
              <Button label="Hide" size="sm" variant="ghost" onPress={() => set("hidden")} />
            ) : null}
          </View>
        ) : question.isMine && status === "open" && !guest ? (
          <View style={styles.actions}>
            <Button
              label="Remove"
              size="sm"
              variant="ghost"
              onPress={() =>
                confirm({
                  title: "Remove your question?",
                  body: "It leaves the question box for everyone.",
                  yes: "Remove",
                  danger: true,
                  onYes: () => onChange({ kind: "remove", id }),
                })
              }
            />
          </View>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  box: { gap: 12 },
  row: { flexDirection: "row", gap: 12, padding: 12 },
  vote: {
    width: 48,
    height: 60,
    borderWidth: 1,
    borderRadius: radius.input,
    alignItems: "center",
    justifyContent: "center",
  },
  votes: { fontFamily: fonts.uiSemibold, fontSize: 14 },
  text: { flex: 1, minWidth: 0, gap: 6 },
  meta: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 19 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
});
