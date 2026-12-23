import { Stack, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { StyleSheet, Text, View } from "react-native";
import {
  Badge,
  Body,
  Button,
  Card,
  ErrorState,
  LoadingState,
  Message,
  Screen,
  Title,
} from "@/components/ui";
import { useChurchSlug } from "@/features/church/church-slug";
import {
  formatTime,
  formatWhen,
  KIND_LABELS,
  useCreateReminder,
  useDeleteReminder,
  useMyReminders,
  useRegistration,
  useSession,
  useSetRegistration,
} from "@/features/sessions/api";
import { useChurchView } from "@/features/church/api";
import { QuestionBox } from "@/features/questions/question-box";
import { errorMessage } from "@/lib/api-client";
import { env } from "@/lib/env";
import { fonts, useTheme } from "@/lib/theme";

/** One session: when, what, who is coming, and how to join. */
export default function SessionDetail() {
  const t = useTheme();
  const slug = useChurchSlug();
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const session = useSession(slug, id);
  const role = useChurchView(slug).data?.myRole;

  if (session.isPending) {
    return (
      <Screen>
        <LoadingState label="Loading the session…" />
      </Screen>
    );
  }
  if (session.isError) {
    return (
      <Screen>
        <ErrorState message={errorMessage(session.error)} onRetry={() => void session.refetch()} />
      </Screen>
    );
  }

  const s = session.data;
  const live = s.status === "live";
  const open = s.status === "scheduled" || live;
  const webUrl = `${env.webUrl}/c/${encodeURIComponent(slug)}/sessions/${encodeURIComponent(id)}`;

  return (
    <>
      <Stack.Screen options={{ title: KIND_LABELS[s.kind] }} />
      <Screen refreshing={session.isRefetching} onRefresh={() => void session.refetch()}>
        <View style={styles.badges}>
          {live ? <Badge tone="live" label="Live now" /> : null}
          {s.status === "ended" ? <Badge label="Ended" /> : null}
          {s.status === "cancelled" ? <Badge tone="error" label="Cancelled" /> : null}
        </View>
        <Title>{s.title}</Title>
        <Text style={[styles.when, { color: t.text2 }]}>
          {formatWhen(s.startsAt)}
          {s.endsAt ? ` – ${formatTime(s.endsAt)}` : ""}
        </Text>

        {s.passage ? (
          <Card>
            <Text style={[styles.label, { color: t.text2 }]}>Passage</Text>
            <Text style={[styles.passage, { color: t.text }]}>{s.passage}</Text>
          </Card>
        ) : null}

        {s.description ? <Body>{s.description}</Body> : null}

        {open ? <Registration slug={slug} id={id} /> : null}
        {s.status === "scheduled" ? <Remind slug={slug} id={id} /> : null}

        {open ? (
          <Card style={styles.join}>
            <Text style={[styles.label, { color: t.text2 }]}>Joining</Text>
            <Body>
              The live room is coming to the app soon. For now, join this session on the Emmaus
              website: it opens in your phone's browser, already on this session.
            </Body>
            <Button
              label={live ? "Join on the website" : "Open on the website"}
              onPress={() => void WebBrowser.openBrowserAsync(webUrl)}
            />
          </Card>
        ) : null}

        {s.status !== "cancelled" ? (
          <QuestionBox sessionId={id} isLeader={role !== undefined && role !== "member"} />
        ) : null}
      </Screen>
    </>
  );
}

/** "I'm coming": the member's place, and how many places are taken. */
function Registration({ slug, id }: { slug: string; id: string }) {
  const t = useTheme();
  const registration = useRegistration(slug, id);
  const setRegistration = useSetRegistration(slug, id);

  if (registration.isPending) return <LoadingState label="Checking your place…" />;
  if (registration.isError) {
    return (
      <Text style={[styles.small, { color: t.error }]}>{errorMessage(registration.error)}</Text>
    );
  }

  const r = registration.data;
  const places =
    r.capacity === null
      ? `${r.registeredCount} coming`
      : `${r.registeredCount} of ${r.capacity} places taken`;

  return (
    <Card style={styles.join}>
      <Text style={[styles.label, { color: t.text2 }]}>Your place</Text>
      <Body>{r.registered ? "You said you are coming." : places}</Body>
      {r.registered ? <Body muted>{places}</Body> : null}
      {r.full && !r.registered ? <Body muted>This session is full.</Body> : null}
      {!r.full || r.registered ? (
        <Button
          label={r.registered ? "I can't come any more" : "I'm coming"}
          variant={r.registered ? "secondary" : "primary"}
          busy={setRegistration.isPending}
          onPress={() => setRegistration.mutate(!r.registered)}
        />
      ) : null}
      {setRegistration.isError ? (
        <Text style={[styles.small, { color: t.error }]}>
          {errorMessage(setRegistration.error)}
        </Text>
      ) : null}
    </Card>
  );
}

/** An email an hour before the session, the same as the website's "Remind me". */
function Remind({ slug, id }: { slug: string; id: string }) {
  const reminders = useMyReminders(slug);
  const create = useCreateReminder(slug);
  const remove = useDeleteReminder(slug);
  const mine = reminders.data?.find((reminder) => reminder.sessionId === id);
  const error = create.error ?? remove.error ?? reminders.error;

  return (
    <Card style={styles.join}>
      <Body>
        {mine
          ? `We will email you at ${formatWhen(mine.remindAt)}.`
          : "Get an email an hour before it starts."}
      </Body>
      <Button
        label={mine ? "Remove reminder" : "Remind me"}
        variant="secondary"
        disabled={reminders.isPending}
        busy={create.isPending || remove.isPending}
        onPress={() =>
          mine
            ? remove.mutate(mine.id)
            : create.mutate({ sessionId: id, minutesBefore: 60, channel: "email" })
        }
      />
      <Message text={error ? errorMessage(error) : undefined} />
    </Card>
  );
}

const styles = StyleSheet.create({
  badges: { flexDirection: "row", gap: 8 },
  when: { fontFamily: fonts.uiSemibold, fontSize: 16 },
  label: { fontFamily: fonts.uiSemibold, fontSize: 13, textTransform: "uppercase" },
  passage: { fontFamily: fonts.displayItalic, fontSize: 20, marginTop: 4 },
  join: { gap: 12 },
  small: { fontFamily: fonts.ui, fontSize: 14 },
});
