import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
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
import { formatDuration, usePlaybackLink, useRecording } from "@/features/recordings/api";
import { Player } from "@/features/recordings/player";
import { errorMessage } from "@/lib/api-client";
import { fonts, palette, useTheme } from "@/lib/theme";

/** A recording: details, chapters and the player. Playback uses a private link the API
 * signs for this person; it is asked for only when they press Play. */
export default function RecordingScreen() {
  const t = useTheme();
  const slug = useChurchSlug();
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const recording = useRecording(slug, id);
  const [wantsToPlay, setWantsToPlay] = useState(false);
  const link = usePlaybackLink(slug, id, wantsToPlay);

  if (recording.isPending) {
    return (
      <Screen>
        <LoadingState label="Loading the recording…" />
      </Screen>
    );
  }
  if (recording.isError) {
    return (
      <Screen>
        <ErrorState
          message={errorMessage(recording.error)}
          onRetry={() => void recording.refetch()}
        />
      </Screen>
    );
  }

  const r = recording.data;
  const meta = [r.speaker, formatDuration(r.durationSeconds), r.seriesTitle]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <Stack.Screen options={{ title: r.seriesTitle ?? "Recording" }} />
      <Screen>
        {link.data ? (
          <Player
            url={link.data.url}
            isAudio={r.contentType?.startsWith("audio/") ?? false}
            chapters={r.chapters}
          />
        ) : (
          <View style={[styles.poster, { backgroundColor: palette.night }]}>
            {link.isFetching ? (
              <LoadingState label="Getting the recording ready…" />
            ) : (
              <Button label="Play" onPress={() => setWantsToPlay(true)} />
            )}
          </View>
        )}
        <Message text={link.isError ? errorMessage(link.error) : undefined} />
        {link.isError ? (
          <Button label="Try again" variant="secondary" onPress={() => void link.refetch()} />
        ) : null}

        <Title>{r.title}</Title>
        {meta ? <Text style={[styles.meta, { color: t.text2 }]}>{meta}</Text> : null}
        {r.description ? <Body>{r.description}</Body> : null}
        {r.expiresAt ? (
          <Body muted>
            Available until{" "}
            {new Date(r.expiresAt).toLocaleDateString(undefined, { dateStyle: "medium" })}.
          </Body>
        ) : null}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  poster: {
    aspectRatio: 16 / 9,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  meta: { fontFamily: fonts.uiSemibold, fontSize: 15 },
});
