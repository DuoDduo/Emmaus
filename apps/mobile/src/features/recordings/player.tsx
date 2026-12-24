import { requireOptionalNativeModule, useEvent } from "expo";
import { useVideoPlayer, VideoView, type VideoPlayer } from "expo-video";
import { Pause, Play, RotateCcw, RotateCw, type LucideIcon } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LoudnessControl, useLoudness } from "@/components/loudness";
import { Card, Message } from "@/components/ui";
import { formatDuration } from "@/features/recordings/api";
import { fonts, radius, useTheme } from "@/lib/theme";

interface Chapter {
  id: string;
  title: string;
  startSeconds: number;
}

/** Android's own loudness effect, from modules/loudness. Missing in Expo Go and on iPhone. */
const Loudness = requireOptionalNativeModule<{
  setGain: (player: VideoPlayer, millibels: number) => Promise<boolean>;
  release: () => Promise<void>;
}>("EmmausLoudness");

/** Plays a recording louder than it was saved. Answers whether this phone can. */
function useBoost(player: VideoPlayer, playing: boolean): boolean {
  const percent = useLoudness("recording");
  const [works, setWorks] = useState(false);

  useEffect(() => {
    if (!Loudness || !playing) return;
    // 200% is twice as strong: 6 decibels, which Android counts in hundredths.
    Loudness.setGain(player, Math.round(2000 * Math.log10(percent / 100)))
      .then(setWorks)
      .catch(() => setWorks(false));
  }, [player, playing, percent]);

  useEffect(
    () => () => {
      Loudness?.release().catch(() => undefined);
    },
    [],
  );
  return works;
}

/** A recording: sound gets a sound player, video a video one. Both with chapters. */
export function Player({
  url,
  isAudio,
  chapters,
}: {
  url: string;
  isAudio: boolean;
  chapters: Chapter[];
}) {
  const t = useTheme();
  const player = useVideoPlayer(url, (p) => {
    p.timeUpdateEventInterval = 0.5;
    p.play();
  });
  const { isPlaying } = useEvent(player, "playingChange", { isPlaying: player.playing });
  const { status } = useEvent(player, "statusChange", { status: player.status });
  const canBoost = useBoost(player, isPlaying);

  return (
    <View style={styles.wrap}>
      {isAudio ? (
        <SoundControls player={player} playing={isPlaying} />
      ) : (
        <VideoView
          player={player}
          style={styles.video}
          nativeControls
          allowsPictureInPicture
          contentFit="contain"
        />
      )}
      <Message
        text={
          status === "error"
            ? "This recording did not play. Check your connection, go back and try again."
            : undefined
        }
      />
      {canBoost ? <LoudnessControl kind="recording" label="Loudness" /> : null}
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

const SKIP = 15;

function SoundControls({ player, playing }: { player: VideoPlayer; playing: boolean }) {
  const t = useTheme();
  const time = useEvent(player, "timeUpdate");
  const [width, setWidth] = useState(0);
  const now = time?.currentTime ?? player.currentTime;
  const length = player.duration || 0;
  const done = length > 0 ? Math.min(1, now / length) : 0;

  function toggle() {
    if (playing) player.pause();
    else if (length > 0 && now >= length - 0.5) player.replay();
    else player.play();
  }

  return (
    <Card style={styles.sound}>
      <Pressable
        accessibilityRole="progressbar"
        accessibilityLabel="Place in the recording"
        accessibilityValue={{ min: 0, max: Math.round(length), now: Math.round(now) }}
        hitSlop={12}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onPress={(event) => {
          if (width && length) player.currentTime = (event.nativeEvent.locationX / width) * length;
        }}
        style={[styles.track, { backgroundColor: t.chip }]}
      >
        <View
          pointerEvents="none"
          style={[styles.done, { width: `${done * 100}%`, backgroundColor: t.action }]}
        />
      </Pressable>
      <View style={styles.times}>
        <Text style={[styles.time, { color: t.text2 }]}>{formatDuration(now)}</Text>
        <Text style={[styles.time, { color: t.text2 }]}>
          {length ? formatDuration(length) : ""}
        </Text>
      </View>
      <View style={styles.buttons}>
        <Round
          icon={RotateCcw}
          label={`Back ${SKIP} seconds`}
          onPress={() => player.seekBy(-SKIP)}
        />
        <Round
          icon={playing ? Pause : Play}
          label={playing ? "Pause" : "Play"}
          main
          onPress={toggle}
        />
        <Round
          icon={RotateCw}
          label={`Forward ${SKIP} seconds`}
          onPress={() => player.seekBy(SKIP)}
        />
      </View>
    </Card>
  );
}

function Round({
  icon: Icon,
  label,
  main,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  main?: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.round,
        main && styles.main,
        { backgroundColor: main ? t.action : t.chip, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <Icon color={main ? t.onAction : t.text} size={main ? 28 : 20} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  video: { width: "100%", aspectRatio: 16 / 9, borderRadius: 16, backgroundColor: "#000" },
  sound: { gap: 10 },
  track: { height: 8, borderRadius: 4, overflow: "hidden" },
  done: { height: 8, borderRadius: 4 },
  times: { flexDirection: "row", justifyContent: "space-between" },
  time: { fontFamily: fonts.uiSemibold, fontSize: 13 },
  buttons: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 20 },
  round: {
    width: 48,
    height: 48,
    borderRadius: radius.chip,
    alignItems: "center",
    justifyContent: "center",
  },
  main: { width: 64, height: 64 },
  chapters: { gap: 4 },
  label: { fontFamily: fonts.uiSemibold, fontSize: 13, textTransform: "uppercase" },
  chapter: { flexDirection: "row", gap: 12, paddingVertical: 10 },
  chapterTime: { fontFamily: fonts.uiSemibold, fontSize: 15, minWidth: 56 },
  chapterTitle: { flex: 1, fontFamily: fonts.ui, fontSize: 15 },
});
