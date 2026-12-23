import { router } from "expo-router";
import {
  ArrowRight,
  BellRing,
  BookOpen,
  CircleCheck,
  Hand,
  Mic,
  MicOff,
  PhoneOff,
  Trophy,
  Video,
} from "lucide-react-native";
import { useRef, useState, type ReactNode } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { EmmausLogo } from "@/components/logo";
import { Body, Button, Highlight } from "@/components/ui";
import { markOnboardingSeen } from "@/lib/first-run";
import { fonts, palette, radius, useTheme } from "@/lib/theme";

interface Slide {
  key: string;
  picture: () => ReactNode;
  title: string;
  accent: string;
  text: string;
}

/** Wording from the Emmaus home page. */
const SLIDES: Slide[] = [
  {
    key: "rooms",
    picture: () => <RoomPicture />,
    title: "Gather your church online.",
    accent: "Walk the Word together.",
    text:
      "Video Bible studies, voice prayer rooms and Sunday livestreams, under your church's " +
      "own name.",
  },
  {
    key: "bible",
    picture: () => <BiblePicture />,
    title: "A Bible the whole room",
    accent: "reads together.",
    text: "When the leader turns to a passage, every screen follows, laptop or phone.",
  },
  {
    key: "week",
    picture: () => <WeekPicture />,
    title: "Carry the Word",
    accent: "through the week.",
    text:
      "Get a reminder before each study, answer live quizzes, and catch up on recordings " +
      "you missed.",
  },
];

/** Shown once, the first time the app opens: three slides, then the welcome screen. */
export default function Onboarding() {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const list = useRef<FlatList<Slide>>(null);
  const [index, setIndex] = useState(0);
  const last = index === SLIDES.length - 1;

  const finish = () => {
    void markOnboardingSeen();
    router.replace("/welcome");
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={styles.top}>
        <EmmausLogo height={24} />
        {last ? null : (
          <Pressable accessibilityRole="button" hitSlop={14} onPress={finish}>
            <Text style={[styles.skip, { color: t.text2 }]}>Skip</Text>
          </Pressable>
        )}
      </View>

      <FlatList
        ref={list}
        data={SLIDES}
        keyExtractor={(slide) => slide.key}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        style={styles.slides}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onMomentumScrollEnd={(event) =>
          setIndex(Math.round(event.nativeEvent.contentOffset.x / width))
        }
        renderItem={({ item }) => (
          // Scrolls on its own, so nothing is cut off on small phones or with large text.
          <ScrollView style={{ width }} contentContainerStyle={styles.slide}>
            {/* The picture repeats what the words below say, so screen readers skip it. */}
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={styles.picture}
            >
              {item.picture()}
            </View>
            <View style={styles.words}>
              <View accessible accessibilityRole="header">
                <Text style={[styles.headline, { color: t.text }]}>{item.title}</Text>
                <Highlight style={styles.headline}>{item.accent}</Highlight>
              </View>
              <Body muted>{item.text}</Body>
            </View>
          </ScrollView>
        )}
      />

      <View style={styles.bottom}>
        <View
          accessible
          accessibilityLabel={`Page ${index + 1} of ${SLIDES.length}`}
          style={styles.dots}
        >
          {SLIDES.map((slide, i) => (
            <View
              key={slide.key}
              style={[
                styles.dot,
                { backgroundColor: i === index ? t.action : t.line },
                i === index && styles.dotOn,
              ]}
            />
          ))}
        </View>
        <Button
          label={last ? "Get started" : "Next"}
          size="lg"
          iconAfter={last ? undefined : ArrowRight}
          onPress={() => {
            if (last) return finish();
            list.current?.scrollToIndex({ index: index + 1, animated: true });
            setIndex(index + 1);
          }}
        />
      </View>
    </SafeAreaView>
  );
}

/* The pictures are drawings of the product with example names, not real people or data. */

function Tile({ name, initials, muted }: { name: string; initials: string; muted?: boolean }) {
  const speaking = name === "Grace";
  return (
    <View style={[styles.tile, speaking && styles.speaking]}>
      <View style={styles.initials}>
        <Text style={styles.initialsText}>{initials}</Text>
      </View>
      <View style={styles.nameplate}>
        {muted ? <MicOff color={palette.moss} size={10} /> : null}
        <Text style={styles.nameplateText}>{name}</Text>
      </View>
    </View>
  );
}

function RoomPicture() {
  return (
    <View style={styles.room}>
      <View style={styles.roomTop}>
        <View style={styles.limeBadge}>
          <Video color={palette.night} size={12} />
          <Text style={styles.limeBadgeText}>Video study</Text>
        </View>
        <View style={styles.limeBadge}>
          <View style={styles.liveDot} />
          <Text style={styles.limeBadgeText}>Live</Text>
        </View>
      </View>
      <View style={styles.tiles}>
        <Tile name="Pastor Ade" initials="PA" />
        <Tile name="Grace" initials="GA" />
      </View>
      <View style={styles.tiles}>
        <Tile name="Tunde" initials="TO" muted />
        <Tile name="Funke" initials="FB" />
      </View>
      <View style={styles.controls}>
        {[Mic, Video, Hand, PhoneOff].map((Icon, i) => (
          <View key={i} style={[styles.control, i === 3 && styles.leave]}>
            <Icon color={palette.moss} size={15} />
          </View>
        ))}
      </View>
    </View>
  );
}

function BiblePicture() {
  const t = useTheme();
  return (
    <View style={styles.stack}>
      <View style={styles.passage}>
        <View style={styles.following}>
          <BookOpen color={palette.lime} size={13} />
          <Text style={styles.followingText}>Following the leader</Text>
        </View>
        <Text style={styles.reference}>Luke 24:32</Text>
        <Text style={styles.verse}>
          And they said one to another, Did not our heart burn within us, while he talked with us
          by the way, and while he{" "}
          <Text style={styles.verseMark}>opened to us the scriptures?</Text>
        </Text>
      </View>
      <View style={[styles.row, { backgroundColor: t.surface, borderColor: t.line }]}>
        <CircleCheck color={t.success} size={18} />
        <Text style={[styles.rowText, { color: t.text }]}>On everyone's screen (8 of 8).</Text>
      </View>
    </View>
  );
}

const WEEK = [
  { day: "Tue", name: "Bible study", time: "7:00 pm" },
  { day: "Wed", name: "Midweek prayer", time: "6:30 pm" },
  { day: "Sun", name: "Service livestream", time: "9:00 am" },
];

function WeekPicture() {
  const t = useTheme();
  return (
    <View style={styles.stack}>
      <View style={[styles.week, { backgroundColor: t.surface, borderColor: t.line }]}>
        {WEEK.map((item) => (
          <View
            key={item.day}
            style={[styles.row, { backgroundColor: t.panel, borderColor: t.panel }]}
          >
            <Text style={[styles.day, { color: t.link }]}>{item.day}</Text>
            <Text style={[styles.rowText, { color: t.text }]}>{item.name}</Text>
            <Text style={[styles.time, { color: t.text2 }]}>{item.time}</Text>
          </View>
        ))}
      </View>
      <View style={[styles.row, { backgroundColor: t.surface, borderColor: t.line }]}>
        <BellRing color={t.action} size={20} />
        <Text style={[styles.rowText, { color: t.text }]}>
          Tuesday Bible study starts in 1 hour
        </Text>
      </View>
      <View style={[styles.row, { backgroundColor: t.panel, borderColor: t.panel }]}>
        <Trophy color={t.action} size={18} />
        <Text style={[styles.rowText, { color: t.text }]}>Quiz results</Text>
        <Text style={[styles.day, { color: t.link }]}>4,250</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
  },
  skip: { fontFamily: fonts.uiSemibold, fontSize: 15 },
  slides: { flex: 1 },
  slide: { flexGrow: 1, paddingBottom: 16 },
  picture: {
    minHeight: 330,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  words: { paddingHorizontal: 24, paddingTop: 28, gap: 12 },
  headline: { fontFamily: fonts.display, fontSize: 33, lineHeight: 39, letterSpacing: -0.33 },
  bottom: { paddingHorizontal: 24, paddingBottom: 16, paddingTop: 8, gap: 22 },
  dots: { flexDirection: "row", justifyContent: "center", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotOn: { width: 24 },

  room: {
    width: "100%",
    maxWidth: 330,
    gap: 8,
    padding: 10,
    borderRadius: 16,
    backgroundColor: "#122219",
  },
  roomTop: { flexDirection: "row", justifyContent: "space-between" },
  limeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: radius.chip,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: palette.lime,
  },
  limeBadgeText: { fontFamily: fonts.uiSemibold, fontSize: 12, color: palette.night },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: palette.night },
  tiles: { flexDirection: "row", gap: 6 },
  tile: {
    flex: 1,
    height: 92,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.06)",
    backgroundColor: palette.nightSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  speaking: { borderColor: palette.lime },
  initials: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginBottom: 8,
    backgroundColor: palette.forest,
    alignItems: "center",
    justifyContent: "center",
  },
  initialsText: { fontFamily: fonts.display, fontSize: 17, color: palette.lime },
  nameplate: {
    position: "absolute",
    left: 6,
    bottom: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: radius.chip,
    paddingHorizontal: 9,
    paddingVertical: 2,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  nameplateText: { fontFamily: fonts.uiSemibold, fontSize: 11, color: palette.moss },
  controls: { flexDirection: "row", justifyContent: "center", gap: 8 },
  control: {
    width: 34,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  leave: { backgroundColor: "#b42318" },

  stack: { width: "100%", maxWidth: 330, gap: 10 },
  passage: { gap: 8, padding: 20, borderRadius: 16, backgroundColor: palette.forest },
  following: { flexDirection: "row", alignItems: "center", gap: 6 },
  followingText: {
    fontFamily: fonts.uiSemibold,
    fontSize: 12,
    letterSpacing: 1.2,
    textTransform: "uppercase",
    color: palette.lime,
  },
  reference: { fontFamily: fonts.display, fontSize: 26, lineHeight: 32, color: palette.paper },
  verse: { fontFamily: fonts.scripture, fontSize: 17, lineHeight: 27, color: palette.paper },
  verseMark: { backgroundColor: palette.lime, color: palette.night },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: radius.input,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  rowText: { flex: 1, fontFamily: fonts.uiSemibold, fontSize: 13, lineHeight: 18 },
  week: { gap: 8, padding: 14, borderWidth: 1, borderRadius: radius.card },
  day: { minWidth: 36, fontFamily: fonts.uiBold, fontSize: 13, textTransform: "uppercase" },
  time: { fontFamily: fonts.ui, fontSize: 13 },
});
