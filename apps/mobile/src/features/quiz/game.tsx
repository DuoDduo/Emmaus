import type { RankedEntry } from "@emmaus/shared";
import { ArrowUp, Crown } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { Body } from "@/components/ui";
import { fonts, palette, radius, useTheme } from "@/lib/theme";

/**
 * The look of the quiz game, as on the website: lettered answers in Emmaus colours, a
 * countdown ring, the board with who moved up, and the winners' podium with confetti.
 */

/** Each answer has its own letter and colour, so people can find it at a glance. */
const OPTION_STYLES = [
  { letter: "A", tile: "#1f4030", ink: "#ffffff" },
  { letter: "B", tile: "#b3541e", ink: "#ffffff" },
  { letter: "C", tile: "#2b6cb0", ink: "#ffffff" },
  { letter: "D", tile: "#c8f04a", ink: "#10231a" },
  { letter: "E", tile: "#6b4fa0", ink: "#ffffff" },
  { letter: "F", tile: "#0f766e", ink: "#ffffff" },
];
export const optionStyle = (index: number) => OPTION_STYLES[index % OPTION_STYLES.length]!;

/** An answer's letter in its colour. */
export function Letter({ index }: { index: number }) {
  const { letter, tile, ink } = optionStyle(index);
  return (
    <View style={[styles.letter, { backgroundColor: tile }]}>
      <Text style={[styles.letterText, { color: ink }]}>{letter}</Text>
    </View>
  );
}

/** Seconds left from a start time, looking four times a second. */
export function useSecondsLeft(startedAt: number | undefined, seconds: number | undefined) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (startedAt === undefined) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [startedAt]);
  if (startedAt === undefined || seconds === undefined) return { left: 0, fraction: 0 };
  // `now` can be a moment older than a question that has just opened.
  const passed = Math.max(0, now - startedAt);
  const leftMs = Math.max(0, seconds * 1000 - passed);
  return { left: Math.ceil(leftMs / 1000), fraction: leftMs / (seconds * 1000) };
}

const RING = 20;
const AROUND = 2 * Math.PI * RING;

/** A ring that empties as time runs out, with the seconds in the middle. */
export function CountdownRing({ left, fraction }: { left: number; fraction: number }) {
  const t = useTheme();
  const color = left <= 5 ? t.error : t.action;
  return (
    <View accessible accessibilityLabel={`${left} seconds left`} style={styles.ring}>
      <Svg viewBox="0 0 48 48" style={[StyleSheet.absoluteFill, styles.turned]}>
        <Circle cx="24" cy="24" r={RING} fill="none" strokeWidth="5" stroke={t.line} />
        <Circle
          cx="24"
          cy="24"
          r={RING}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={AROUND}
          strokeDashoffset={AROUND * (1 - fraction)}
          stroke={color}
        />
      </Svg>
      <Text style={[styles.seconds, { color: left <= 5 ? t.error : t.text }]}>{left}</Text>
    </View>
  );
}

/** "1st", "2nd", "3rd", "4th"… */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

/** The board: place, name, points, and an arrow for anyone who moved up. */
export function RankBoard({ entries, meId }: { entries: RankedEntry[]; meId?: string }) {
  const t = useTheme();
  if (entries.length === 0) return <Body muted>No points yet.</Body>;
  return (
    <View style={styles.board}>
      {entries.map((entry) => {
        const climbed = entry.previousRank ? entry.previousRank - entry.rank : 0;
        const mine = entry.profileId === meId;
        return (
          <View
            key={entry.profileId}
            accessible
            accessibilityLabel={
              `${ordinal(entry.rank)}, ${entry.displayName}, ${entry.points} points` +
              (climbed > 0 ? `, up ${climbed}` : "")
            }
            style={[
              styles.place,
              { borderColor: mine ? t.action : t.line },
              mine && { backgroundColor: t.chip },
            ]}
          >
            <View style={styles.rank}>
              {entry.rank === 1 ? (
                <Crown color={t.dark ? palette.lime : "#6f8f1f"} size={18} />
              ) : (
                <Text style={[styles.rankText, { color: t.text2 }]}>{entry.rank}</Text>
              )}
            </View>
            <Text numberOfLines={1} style={[styles.name, { color: t.text }]}>
              {entry.displayName}
            </Text>
            {climbed > 0 ? (
              <View style={styles.climbed}>
                <ArrowUp color={t.success} size={14} />
                <Text style={[styles.small, { color: t.success }]}>{climbed}</Text>
              </View>
            ) : null}
            <Text style={[styles.points, { color: t.text }]}>{entry.points.toLocaleString()}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** The top three on steps of different heights, winner in the middle. */
export function Podium({ entries }: { entries: RankedEntry[] }) {
  const t = useTheme();
  const [first, second, third] = entries;
  const steps = [
    { entry: second, height: 64, place: 2 },
    { entry: first, height: 96, place: 1 },
    { entry: third, height: 48, place: 3 },
  ];
  return (
    <View style={styles.podium}>
      {steps.map(({ entry, height, place }) => (
        <View key={place} style={styles.step}>
          {entry ? (
            <>
              {place === 1 ? <Crown color={t.dark ? palette.lime : "#6f8f1f"} size={22} /> : null}
              <Text numberOfLines={1} style={[styles.small, styles.bold, { color: t.text }]}>
                {entry.displayName}
              </Text>
              <Text style={[styles.small, { color: t.text2 }]}>
                {entry.points.toLocaleString()}
              </Text>
              <View
                style={[
                  styles.block,
                  { height, backgroundColor: place === 1 ? palette.lime : palette.forest },
                ]}
              >
                <Text
                  style={[
                    styles.blockText,
                    { color: place === 1 ? palette.night : palette.white },
                  ]}
                >
                  {ordinal(place)}
                </Text>
              </View>
            </>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const COLORS = ["#c8f04a", "#1f4030", "#b3541e", "#2b6cb0", "#f4f6f1", "#6b4fa0"];
const FALL = 420;
const PIECES = Array.from({ length: 36 }, (_, i) => ({
  left: `${(i * 37) % 100}%` as const,
  delay: (i % 12) * 0.03,
  color: COLORS[i % COLORS.length],
  size: 6 + (i % 4) * 2,
  turn: `${(i * 47) % 360}deg`,
}));

/** Falling confetti for the end of the quiz. Left out for people who ask for less motion. */
export function Confetti() {
  const progress = useRef(new Animated.Value(0)).current;
  const [show, setShow] = useState(false);
  useEffect(() => {
    let current = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!current || reduce) return;
      setShow(true);
      Animated.timing(progress, {
        toValue: 1,
        duration: 3600,
        easing: Easing.linear,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (current && finished) setShow(false);
      });
    });
    return () => {
      current = false;
      progress.stopAnimation();
    };
  }, [progress]);
  if (!show) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, styles.confetti]}
    >
      {PIECES.map((piece, i) => (
        <Animated.View
          key={i}
          style={{
            position: "absolute",
            top: -14,
            left: piece.left,
            width: piece.size,
            height: piece.size * 0.45,
            backgroundColor: piece.color,
            transform: [
              {
                translateY: progress.interpolate({
                  inputRange: [0, piece.delay, piece.delay + 0.6, 1],
                  outputRange: [0, 0, FALL, FALL],
                }),
              },
              { rotate: piece.turn },
            ],
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  letter: {
    width: 26,
    height: 26,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  letterText: { fontFamily: fonts.uiBold, fontSize: 13 },
  ring: { width: 56, height: 56, alignItems: "center", justifyContent: "center" },
  turned: { transform: [{ rotate: "-90deg" }] },
  seconds: { fontFamily: fonts.display, fontSize: 18 },
  board: { gap: 6 },
  place: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: radius.input,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  rank: { width: 24, alignItems: "center" },
  rankText: { fontFamily: fonts.display, fontSize: 17 },
  name: { flex: 1, fontFamily: fonts.uiSemibold, fontSize: 15 },
  climbed: { flexDirection: "row", alignItems: "center" },
  points: { fontFamily: fonts.uiSemibold, fontSize: 15, fontVariant: ["tabular-nums"] },
  small: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 19 },
  bold: { fontFamily: fonts.uiSemibold },
  podium: { flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 8 },
  step: { flex: 1, maxWidth: 112, alignItems: "center", gap: 3 },
  block: {
    alignSelf: "stretch",
    alignItems: "center",
    paddingTop: 6,
    borderTopLeftRadius: radius.input,
    borderTopRightRadius: radius.input,
  },
  blockText: { fontFamily: fonts.display, fontSize: 18 },
  confetti: { overflow: "hidden" },
});
