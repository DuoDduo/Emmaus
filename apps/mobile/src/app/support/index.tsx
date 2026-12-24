import { TICKET_CATEGORIES, type SupportTicket, type TicketCategory } from "@emmaus/shared";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Select } from "@/components/form";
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
  SectionTitle,
  TextField,
} from "@/components/ui";
import { useMe } from "@/features/church/api";
import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  useMySupport,
  useOpenRequest,
} from "@/features/support/api";
import { errorMessage } from "@/lib/api-client";
import { fonts, useTheme } from "@/lib/theme";

/** Ask the Emmaus team, and see what you asked before. */
export default function Support() {
  const mine = useMySupport();
  const [asking, setAsking] = useState(false);
  return (
    <Screen refreshing={mine.isRefetching} onRefresh={() => void mine.refetch()}>
      <PageTitle
        eyebrow="Emmaus"
        title="Help and support"
        intro="Ask the Emmaus team anything: a question, something that isn't working, or an idea."
      />
      {asking ? (
        <NewRequestForm onClose={() => setAsking(false)} />
      ) : (
        <View style={styles.actions}>
          <Button label="Ask the Emmaus team" onPress={() => setAsking(true)} />
          <Button
            label="Questions and answers"
            variant="secondary"
            onPress={() => router.push("/help")}
          />
        </View>
      )}
      <View style={styles.list}>
        <SectionTitle title="Your requests" />
        {mine.isPending ? (
          <LoadingState />
        ) : mine.isError ? (
          <ErrorState message={errorMessage(mine.error)} onRetry={() => void mine.refetch()} />
        ) : mine.data.length === 0 ? (
          <Body muted>You haven't asked anything yet.</Body>
        ) : (
          mine.data.map((ticket) => <Row key={ticket.id} ticket={ticket} />)
        )}
      </View>
    </Screen>
  );
}

function Row({ ticket }: { ticket: SupportTicket }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: "/support/[id]", params: { id: ticket.id } })}
      style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
    >
      <Card style={styles.row}>
        <Text style={[styles.subject, { color: t.text }]}>{ticket.subject}</Text>
        <Text style={[styles.meta, { color: t.text2 }]}>
          #{ticket.number} · {CATEGORY_LABELS[ticket.category]}
        </Text>
        <Badge
          tone={ticket.unread ? "live" : ticket.status === "open" ? "warning" : "neutral"}
          label={ticket.unread ? "New reply" : STATUS_LABELS[ticket.status]}
        />
      </Card>
    </Pressable>
  );
}

/** Stands for "Not about a church" in the list of churches; never sent. */
const NO_CHURCH = "";

function NewRequestForm({ onClose }: { onClose: () => void }) {
  const churches = (useMe().data?.churches ?? []).filter((church) => church.status === "active");
  const open = useOpenRequest();
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState<TicketCategory>("question");
  const [church, setChurch] = useState<string>(churches[0]?.slug ?? NO_CHURCH);
  const [body, setBody] = useState("");
  const ready = subject.trim().length >= 3 && Boolean(body.trim());

  function submit() {
    open.mutate(
      {
        subject: subject.trim(),
        category,
        body: body.trim(),
        orgSlug: church || undefined,
      },
      {
        onSuccess: (ticket) => {
          onClose();
          router.push({ pathname: "/support/[id]", params: { id: ticket.id } });
        },
      },
    );
  }

  return (
    <Card>
      <SectionTitle title="What can we help with?" />
      <Select
        label="About"
        value={category}
        onChange={setCategory}
        options={TICKET_CATEGORIES.map((value) => ({ value, label: CATEGORY_LABELS[value] }))}
      />
      {churches.length ? (
        <Select
          label="Church"
          value={church}
          onChange={setChurch}
          options={[
            ...churches.map(({ slug, name }) => ({ value: slug, label: name })),
            { value: NO_CHURCH, label: "Not about a church" },
          ]}
        />
      ) : null}
      <TextField
        label="Subject"
        input={{ value: subject, onChangeText: setSubject, maxLength: 140 }}
      />
      <TextField
        label="Tell us more"
        hint="What happened, and what you expected. The more you say, the faster we can help."
        input={{ value: body, onChangeText: setBody, multiline: true, maxLength: 5000 }}
      />
      <Message text={open.isError ? errorMessage(open.error) : undefined} />
      <Button label="Send to Emmaus" disabled={!ready} busy={open.isPending} onPress={submit} />
      <Button label="Cancel" variant="ghost" onPress={onClose} />
    </Card>
  );
}

const styles = StyleSheet.create({
  actions: { gap: 10 },
  list: { gap: 12 },
  row: { gap: 6, padding: 16 },
  subject: { fontFamily: fonts.uiSemibold, fontSize: 16, lineHeight: 23 },
  meta: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 19 },
});
