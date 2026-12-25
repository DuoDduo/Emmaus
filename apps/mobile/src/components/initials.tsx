import { StyleSheet, Text, View } from "react-native";
import { fonts, useTheme } from "@/lib/theme";

/** "Ada Sample" -> "AS". */
export const initialsOf = (name: string): string =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");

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
