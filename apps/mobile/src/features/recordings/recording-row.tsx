import type { Recording } from "@emmaus/shared";
import { router } from "expo-router";
import { Download, Play } from "lucide-react-native";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Badge, Button, Card, Message } from "@/components/ui";
import { formatDuration, useDownload } from "@/features/recordings/api";
import { formatWhen } from "@/features/sessions/api";
import { errorMessage } from "@/lib/api-client";
import { fonts, radius, useTheme } from "@/lib/theme";

/** One library item. Once it is ready: Watch (or Listen) opens it, Download saves it. */
export function RecordingRow({ slug, recording }: { slug: string; recording: Recording }) {
  const t = useTheme();
  const download = useDownload(slug, recording.id);
  const audio = recording.contentType?.startsWith("audio/") ?? false;
  const meta = [
    formatWhen(recording.startedAt),
    formatDuration(recording.durationSeconds),
    recording.speaker,
    recording.seriesTitle,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Card>
      <View style={styles.text}>
        <Text style={[styles.title, { color: t.text }]}>{recording.title}</Text>
        <Text style={[styles.meta, { color: t.text2 }]}>{meta}</Text>
      </View>
      {recording.status === "ready" ? (
        <View style={styles.actions}>
          <Button
            label={audio ? "Listen" : "Watch"}
            size="sm"
            icon={Play}
            accessibilityHint={`Opens ${recording.title}`}
            onPress={() =>
              router.push({
                pathname: "/c/[slug]/recordings/[id]",
                params: { slug, id: recording.id },
              })
            }
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Download ${recording.title}`}
            accessibilityState={{ busy: download.isPending }}
            disabled={download.isPending}
            hitSlop={4}
            onPress={() => download.mutate()}
            style={[styles.download, { backgroundColor: t.surface, borderColor: t.line }]}
          >
            {download.isPending ? (
              <ActivityIndicator color={t.text} size="small" />
            ) : (
              <Download color={t.text} size={18} />
            )}
          </Pressable>
        </View>
      ) : (
        <Badge
          tone={recording.status === "failed" ? "error" : "warning"}
          label={recording.status === "failed" ? "Failed" : "Processing"}
        />
      )}
      <Message text={download.isError ? errorMessage(download.error) : undefined} />
    </Card>
  );
}

const styles = StyleSheet.create({
  text: { gap: 4 },
  title: { fontFamily: fonts.display, fontSize: 18, lineHeight: 24 },
  meta: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 19 },
  actions: { flexDirection: "row", alignItems: "center", gap: 8 },
  download: {
    width: 40,
    height: 40,
    borderWidth: 1,
    borderRadius: radius.button,
    alignItems: "center",
    justifyContent: "center",
  },
});
