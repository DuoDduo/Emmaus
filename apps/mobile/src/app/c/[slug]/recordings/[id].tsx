import { Stack, useLocalSearchParams } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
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
          <Player url={link.data.url} chapters={r.chapters} />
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

function Player({
  url,
  chapters,
}: {
  url: string;
  chapters: { id: string; title: string; startSeconds: number }[];
}) {
  const t = useTheme();
  const player = useVideoPlayer(url, (p) => {
    p.play();
  });

  return (
    <View style={styles.playerWrap}>
      <VideoView
        player={player}
        style={styles.video}
        nativeControls
        allowsPictureInPicture
        contentFit="contain"
      />
      {chapters.length ? (
        <Card style={styles.chapters}>
          <Text style={[styles.label, { color: t.text2 }]}>Chapters</Text>
          {chapters.map((c) => (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityLabel={`Jump to ${c.title}`}
              onPress={() => {
                player.currentTime = c.startSeconds;
                player.play();
              }}
              style={styles.chapter}
            >
              <Text style={[styles.chapterTime, { color: t.link }]}>
                {formatDuration(c.startSeconds)}
              </Text>
              <Text style={[styles.chapterTitle, { color: t.text }]}>{c.title}</Text>
            </Pressable>
          ))}
        </Card>
      ) : null}
    </View>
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
  playerWrap: { gap: 12 },
  video: { width: "100%", aspectRatio: 16 / 9, borderRadius: 16, backgroundColor: "#000" },
  meta: { fontFamily: fonts.uiSemibold, fontSize: 15 },
  chapters: { gap: 4 },
  label: { fontFamily: fonts.uiSemibold, fontSize: 13, textTransform: "uppercase" },
  chapter: { flexDirection: "row", gap: 12, paddingVertical: 10 },
  chapterTime: { fontFamily: fonts.uiSemibold, fontSize: 15, minWidth: 56 },
  chapterTitle: { flex: 1, fontFamily: fonts.ui, fontSize: 15 },
});
