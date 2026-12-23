import type { Session } from "@emmaus/shared";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  Badge,
  Body,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
} from "@/components/ui";
import { useChurchView } from "@/features/church/api";
import { formatWhen, KIND_LABELS, useSessions } from "@/features/sessions/api";
import { errorMessage } from "@/lib/api-client";
import { fonts, useTheme } from "@/lib/theme";

/** A church's upcoming and live sessions. */
export default function Schedule() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const church = useChurchView(slug);
  const sessions = useSessions(slug);

  const refresh = () => {
    void church.refetch();
    void sessions.refetch();
  };

  return (
    <>
      <Stack.Screen options={{ title: church.data?.name ?? "Schedule" }} />
      <Screen refreshing={sessions.isRefetching} onRefresh={refresh}>
        {church.data?.welcomeMessage ? <Body muted>{church.data.welcomeMessage}</Body> : null}

        {church.isError ? (
          <ErrorState message={errorMessage(church.error)} onRetry={refresh} />
        ) : sessions.isPending ? (
          <LoadingState label="Loading the schedule…" />
        ) : sessions.isError ? (
          <ErrorState message={errorMessage(sessions.error)} onRetry={refresh} />
        ) : sessions.data.length === 0 ? (
          <EmptyState
            title="Nothing on the schedule"
            message="When your church plans a session it will show here."
          />
        ) : (
          sessions.data.map((session) => (
            <SessionRow key={session.id} slug={slug} session={session} />
          ))
        )}
      </Screen>
    </>
  );
}

function SessionRow({ slug, session }: { slug: string; session: Session }) {
  const t = useTheme();
  const live = session.status === "live";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${session.title}, ${live ? "live now" : formatWhen(session.startsAt)}`}
      onPress={() =>
        router.push({
          pathname: "/c/[slug]/sessions/[id]",
          params: { slug, id: session.id },
        })
      }
      style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
    >
      <Card style={styles.row}>
        <View style={styles.top}>
          <Text style={[styles.when, { color: t.text2 }]}>
            {live ? "Live now" : formatWhen(session.startsAt)}
          </Text>
          {live ? <Badge tone="live" label="Live" /> : null}
          {session.status === "cancelled" ? <Badge tone="error" label="Cancelled" /> : null}
        </View>
        <Text style={[styles.title, { color: t.text }]}>{session.title}</Text>
        <Text style={[styles.meta, { color: t.text2 }]}>
          {KIND_LABELS[session.kind]}
          {session.passage ? ` · ${session.passage}` : ""}
        </Text>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { gap: 6 },
  top: { flexDirection: "row", alignItems: "center", gap: 8 },
  when: { fontFamily: fonts.uiSemibold, fontSize: 14, flexShrink: 1 },
  title: { fontFamily: fonts.display, fontSize: 19 },
  meta: { fontFamily: fonts.ui, fontSize: 14 },
});
