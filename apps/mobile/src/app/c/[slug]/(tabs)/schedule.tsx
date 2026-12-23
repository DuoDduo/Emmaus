import { StyleSheet, View } from "react-native";
import { EmptyState, ErrorState, LoadingState, PageTitle, Screen } from "@/components/ui";
import { useChurchSlug } from "@/features/church/church-slug";
import { useSessions } from "@/features/sessions/api";
import { SessionRow } from "@/features/sessions/session-row";
import { errorMessage } from "@/lib/api-client";

/** A church's upcoming and live sessions, soonest first. */
export default function Schedule() {
  const slug = useChurchSlug();
  const sessions = useSessions(slug);

  return (
    <Screen refreshing={sessions.isRefetching} onRefresh={() => void sessions.refetch()}>
      <PageTitle title="Schedule" intro="Studies, prayer meetings and services." />
      {sessions.isPending ? (
        <LoadingState label="Loading the schedule…" />
      ) : sessions.isError ? (
        <ErrorState
          message={errorMessage(sessions.error)}
          onRetry={() => void sessions.refetch()}
        />
      ) : sessions.data.length === 0 ? (
        <EmptyState
          title="Nothing on the schedule"
          message="When your church plans a session it will show here."
        />
      ) : (
        <View style={styles.list}>
          {sessions.data.map((session) => (
            <SessionRow key={session.id} slug={slug} session={session} />
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ list: { gap: 12 } });
