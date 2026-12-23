import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageTitle,
  Screen,
  TextField,
} from "@/components/ui";
import { useChurchSlug } from "@/features/church/church-slug";
import { useRecordings } from "@/features/recordings/api";
import { RecordingRow } from "@/features/recordings/recording-row";
import { errorMessage } from "@/lib/api-client";

/** The church's recordings and uploads. The server lists only what this person may
 * watch; the search box filters that list on the phone. */
export default function Library() {
  const slug = useChurchSlug();
  const recordings = useRecordings(slug);
  const [search, setSearch] = useState("");

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const all = recordings.data ?? [];
    if (!q) return all;
    return all.filter((r) =>
      [r.title, r.speaker, r.seriesTitle, r.sessionTitle]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(q)),
    );
  }, [recordings.data, search]);

  return (
    <Screen refreshing={recordings.isRefetching} onRefresh={() => void recordings.refetch()}>
      <PageTitle title="Library" intro="Watch and listen to studies, services and sermons." />
      {recordings.data?.length ? (
        <TextField
          label="Search the library"
          input={{
            value: search,
            onChangeText: setSearch,
            placeholder: "Title, speaker or series",
            returnKeyType: "search",
            clearButtonMode: "while-editing",
          }}
        />
      ) : null}
      {recordings.isPending ? (
        <LoadingState label="Loading the library…" />
      ) : recordings.isError ? (
        <ErrorState
          message={errorMessage(recordings.error)}
          onRetry={() => void recordings.refetch()}
        />
      ) : recordings.data.length === 0 ? (
        <EmptyState
          title="No recordings yet"
          message="When your church records a session or adds a sermon, it will be here."
        />
      ) : shown.length === 0 ? (
        <EmptyState title="Nothing matches" message={`No recordings match “${search.trim()}”.`} />
      ) : (
        <View style={styles.list}>
          {shown.map((r) => (
            <RecordingRow key={r.id} slug={slug} recording={r} />
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ list: { gap: 12 } });
