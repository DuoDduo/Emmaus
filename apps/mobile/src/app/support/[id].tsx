import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  Badge,
  Body,
  Button,
  Card,
  ErrorState,
  LoadingState,
  Message,
  PageTitle,
  Screen,
  TextField,
} from "@/components/ui";
import { formatWhen } from "@/features/sessions/api";
import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  useAnswerTicket,
  useMyTicket,
} from "@/features/support/api";
import { errorMessage } from "@/lib/api-client";
import { fonts, useTheme } from "@/lib/theme";

/** One conversation with the Emmaus team. */
export default function Conversation() {
  const t = useTheme();
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const ticket = useMyTicket(id);
  const answer = useAnswerTicket(id);
  const [body, setBody] = useState("");

  if (ticket.isPending) {
    return (
      <Screen>
        <LoadingState />
      </Screen>
    );
  }
  if (ticket.isError) {
    return (
      <Screen>
        <ErrorState message={errorMessage(ticket.error)} onRetry={() => void ticket.refetch()} />
      </Screen>
    );
  }

  const data = ticket.data;
  return (
    <Screen refreshing={ticket.isRefetching} onRefresh={() => void ticket.refetch()}>
      <PageTitle
        eyebrow={`Request #${data.number}`}
        title={data.subject}
        intro={[CATEGORY_LABELS[data.category], data.churchName].filter(Boolean).join(" · ")}
      />
      <Badge
        tone={data.status === "open" ? "warning" : "neutral"}
        label={STATUS_LABELS[data.status]}
      />
      <View style={styles.messages}>
        {data.messages.map((message) => (
          <Card
            key={message.id}
            style={[styles.message, message.fromStaff && { backgroundColor: t.panel }]}
          >
            <Text style={[styles.author, { color: t.text }]}>
              {message.fromStaff ? `${message.authorName}, Emmaus` : "You"}
            </Text>
            <Body>{message.body}</Body>
            <Text style={[styles.when, { color: t.text2 }]}>{formatWhen(message.createdAt)}</Text>
          </Card>
        ))}
      </View>
      {data.status === "closed" ? (
        <Body muted>This request is closed. Send a new request and the team will pick it up.</Body>
      ) : (
        <Card>
          <TextField
            label="Reply"
            input={{ value: body, onChangeText: setBody, multiline: true, maxLength: 5000 }}
          />
          <Message text={answer.isError ? errorMessage(answer.error) : undefined} />
          <Button
            label="Send reply"
            disabled={!body.trim()}
            busy={answer.isPending}
            onPress={() => answer.mutate(body.trim(), { onSuccess: () => setBody("") })}
          />
          {data.status !== "resolved" ? (
            <Button
              label="This is sorted"
              variant="ghost"
              disabled={answer.isPending}
              onPress={() => answer.mutate(null)}
            />
          ) : null}
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  messages: { gap: 12 },
  message: { gap: 6, padding: 16 },
  author: { fontFamily: fonts.uiSemibold, fontSize: 14, lineHeight: 19 },
  when: { fontFamily: fonts.ui, fontSize: 13, lineHeight: 18 },
});
