import { StyleSheet, Text, View } from "react-native";
import { fonts, useTheme } from "@/lib/theme";

/** "Ada Sample" -> "AS": first and last word, as on the website. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0]![0], words.at(-1)![0]] : [words[0]?.[0] ?? ""];
  return letters.join("").toUpperCase();
}

/** A person's initials in a circle. The name is always written beside it, so screen readers
 * skip this. */
export function Initials({ name, size = 44 }: { name: string; size?: number }) {
  const t = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: t.chip },
      ]}
    >
      <Text
        maxFontSizeMultiplier={1.2}
        style={[styles.letters, { fontSize: Math.round(size * 0.36), color: t.text }]}
      >
        {initialsOf(name)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: "center", justifyContent: "center" },
  letters: { fontFamily: fonts.uiSemibold },
});
