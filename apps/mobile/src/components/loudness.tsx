import * as SecureStore from "expo-secure-store";
import { Minus, Plus, type LucideIcon } from "lucide-react-native";
import { useSyncExternalStore } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fonts, radius, useTheme } from "@/lib/theme";

/**
 * How loud other people sound in live rooms, and how loud recordings play, as a percent of
 * how the sound arrived. Both start above 100, because voices come in quiet on many phones.
 * Kept on this phone.
 */
const KINDS = {
  room: { key: "emmaus.room-loudness", start: 200, min: 50, max: 400 },
  recording: { key: "emmaus.recording-loudness", start: 200, min: 100, max: 400 },
} as const;
const STEP = 50;

type Kind = keyof typeof KINDS;

const values: Partial<Record<Kind, number>> = {};
const listeners = new Set<() => void>();

function read(kind: Kind): number {
  const known = values[kind];
  if (known !== undefined) return known;
  const { key, start, min, max } = KINDS[kind];
  let value: number = start;
  try {
    const saved = Number(SecureStore.getItem(key));
    if (saved >= min && saved <= max) value = saved;
  } catch {
    // The phone cannot say: use the usual loudness.
  }
  values[kind] = value;
  return value;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useLoudness = (kind: Kind): number =>
  useSyncExternalStore(subscribe, () => read(kind));

function choose(kind: Kind, value: number) {
  values[kind] = value;
  listeners.forEach((listener) => listener());
  // Not saving only means choosing again next time.
  SecureStore.setItemAsync(KINDS[kind].key, String(value)).catch(() => undefined);
}

/** Quieter and louder buttons, with how loud it is now between them. */
export function LoudnessControl({ kind, label }: { kind: Kind; label: string }) {
  const t = useTheme();
  const percent = useLoudness(kind);
  const { min, max } = KINDS[kind];
  const change = (by: number) =>
    choose(kind, Math.min(max, Math.max(min, Math.round((percent + by) / STEP) * STEP)));

  const step = (by: number, Icon: LucideIcon, atEnd: boolean) => (
    <Pressable
      disabled={atEnd}
      hitSlop={4}
      onPress={() => change(by)}
      style={({ pressed }) => [
        styles.step,
        { backgroundColor: pressed ? t.panel : t.chip, opacity: atEnd ? 0.4 : 1 },
      ]}
    >
      <Icon color={t.text} size={18} />
    </Pressable>
  );

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: percent, text: `${percent}%` }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={({ nativeEvent }) =>
        change(nativeEvent.actionName === "increment" ? STEP : -STEP)
      }
      style={styles.row}
    >
      <Text style={[styles.label, { color: t.text }]}>{label}</Text>
      {step(-STEP, Minus, percent <= min)}
      <Text style={[styles.percent, { color: t.text }]}>{percent}%</Text>
      {step(STEP, Plus, percent >= max)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 },
  label: { flex: 1, fontFamily: fonts.uiSemibold, fontSize: 15, lineHeight: 20 },
  step: {
    width: 42,
    height: 42,
    borderRadius: radius.button,
    alignItems: "center",
    justifyContent: "center",
  },
  percent: {
    minWidth: 48,
    textAlign: "center",
    fontFamily: fonts.uiSemibold,
    fontSize: 15,
  },
});
